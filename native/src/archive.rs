//! Restricted ZIP and TAR.GZ extraction for authenticated runtime archives.
//! TAR links are materialized as bounded copies of internal files and simple directories.
//! Other special entries are rejected; caller owns and serializes the root.
use std::{collections::BTreeMap, fs::{self, File, OpenOptions}, io::{self, Read, Seek}, path::{Path, PathBuf}};
// Archive components may contain '+' (JDK build numbers) and dotfiles.
// Keep the stricter download filename validator unchanged.
fn safe_component(s:&str)->bool {
    if s.is_empty() || s.len()>128 || s=="." || s==".." || s.ends_with('.') {return false;}
    if !s.bytes().all(|b|b.is_ascii_alphanumeric() || matches!(b,b'.'|b'-'|b'_'|b'+'|0x24) {return false;}
    let stem=s.split('.').next().unwrap_or("").to_ascii_uppercase();
    !matches!(stem.as_str(),"CON"|"PRN"|"AUX"|"NUL")
        && !(stem.len()==4 && (stem.starts_with("COM")||stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit())
}
fn reason(s:&'static str)->io::Error {io::Error::new(io::ErrorKind::InvalidData,s)}

const MAX_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_ENTRIES: usize = 20000;
fn invalid() -> io::Error { io::ErrorKind::InvalidData.into() }

struct Extraction {
    entries: usize,
    bytes: u64,
    seen: BTreeMap<String, (String, bool)>,
}
impl Extraction {
    fn new() -> Self { Self { entries:0, bytes:0, seen:BTreeMap::new() } }
    fn path(&mut self, raw: &str, directory: bool) -> io::Result<PathBuf> {
        self.entries += 1;
        if self.entries>MAX_ENTRIES || raw.len()>512 { return Err(invalid()); }
        let name=if directory {raw.strip_suffix('/').unwrap_or(raw)} else {raw};
        let parts:Vec<_>=name.split('/').collect();
        if parts.len()>16 || !parts.iter().all(|p|safe_component(p)) {return Err(io::Error::new(io::ErrorKind::InvalidData,format!("unsafe archive path component: {:?}",name.chars().take(160).collect::<String>())));}
        for i in 1..=parts.len() {
            let original=parts[..i].join("/");
            let key=original.to_ascii_lowercase();
            let is_dir=i<parts.len() || directory;
            if let Some((old,old_dir))=self.seen.get(&key) {
                if old!=&original || *old_dir!=is_dir || !is_dir {return Err(io::Error::new(io::ErrorKind::InvalidData,format!("archive path collision: {original:?}")));}
            } else {self.seen.insert(key,(original,is_dir));}
        }
        let mut path=PathBuf::new();
        for p in parts {path.push(p);}
        Ok(path)
    }
    fn write(&mut self, root:&Path, path:&Path, source:impl Read, size:u64, executable:bool)->io::Result<()> {
        self.bytes=self.bytes.checked_add(size).ok_or_else(invalid)?;
        if self.bytes>MAX_BYTES {return Err(invalid());}
        let dest=root.join(path);
        fs::create_dir_all(dest.parent().ok_or_else(invalid)?)?;
        let mut file=OpenOptions::new().write(true).create_new(true).open(&dest)?;
        let actual=io::copy(&mut source.take(size+1),&mut file)?;
        if actual!=size {return Err(invalid());}
        #[cfg(unix)] {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&dest,fs::Permissions::from_mode(if executable {0o755}else{0o644}))?;
        }
        #[cfg(not(unix))]
        let _=executable;
        Ok(())
    }
}
fn unzip(reader:impl Read+Seek,root:&Path)->io::Result<()> {
    let mut zip=zip::ZipArchive::new(reader).map_err(|_|invalid())?;
    if zip.len()>MAX_ENTRIES {return Err(invalid());}
    let mut state=Extraction::new();
    for i in 0..zip.len() {
        let mut entry=zip.by_index(i).map_err(|_|invalid())?;
        let directory=entry.is_dir();
        let mode=entry.unix_mode().unwrap_or(0);
        let kind=mode & 0o170000;
        if kind!=0 && kind!=(if directory {0o040000}else{0o100000}) {return Err(reason("unsupported ZIP entry type"));}
        let path=state.path(entry.name().map_err(|_|invalid())?.as_ref(),directory)?;
        if directory {fs::create_dir_all(root.join(path))?;}
        else {
            let size=entry.size();
            state.write(root,&path,&mut entry,size,mode&0o111!=0)?;
        }
    }
    Ok(())
}
// Resolve relative symbolic links or archive-root-relative hard links.
// The first component (runtime wrapper) must never be escaped.
fn link_target(path:&Path,raw:&str,symbolic:bool)->io::Result<PathBuf> {
    if raw.is_empty() || raw.len()>512 {return Err(reason("invalid TAR link target"));}
    let mut parts:Vec<String>=if symbolic {
        path.parent().ok_or_else(invalid)?.iter().map(|p|p.to_str().unwrap_or("").to_owned()).collect()
    } else {Vec::new()};
    for part in raw.split('/') {
        match part {
            "."=>(),
            ".." if symbolic && parts.len()>1=>{parts.pop();},
            _ if safe_component(part)=>parts.push(part.to_owned()),
            _=>return Err(reason("unsafe TAR link target")),
        }
        if parts.len()>16 {return Err(invalid());}
    }
    if parts.len()<2 || path.iter().next().and_then(|p|p.to_str())!=Some(parts[0].as_str()) {
        return Err(reason("TAR link escapes runtime wrapper"));
    }
    Ok(parts.iter().collect())
}
fn resolve_link(path:&Path,links:&BTreeMap<PathBuf,PathBuf>,regular:&std::collections::BTreeSet<PathBuf>)->io::Result<PathBuf> {
    let mut current=path;
    let mut seen=std::collections::BTreeSet::new();
    for _ in 0..32 {
        if regular.contains(current){return Ok(current.to_owned());}
        if !seen.insert(current.to_owned()){return Err(reason("cyclic TAR link"));}
        current=links.get(current).map(PathBuf::as_path).ok_or_else(||io::Error::new(io::ErrorKind::InvalidData,format!("TAR link target missing: {:?} -> {:?}",path,current)))?;
    }
    Err(reason("TAR link chain too long"))
}
fn untar(reader:impl Read,root:&Path)->io::Result<()> {
    let decoder=flate2::read::GzDecoder::new(reader);
    let mut archive=tar::Archive::new(decoder);
    let mut state=Extraction::new();
    let mut links=BTreeMap::new();
    let mut regular=std::collections::BTreeSet::new();
    for item in archive.entries()? {
        let mut entry=item?;
        let kind=entry.header().entry_type();
        if !kind.is_file() && !kind.is_dir() && !kind.is_symlink() && !kind.is_hard_link() {return Err(reason("unsupported TAR entry type"));}
        let raw=entry.path_bytes();
        let name=std::str::from_utf8(&raw).map_err(|_|invalid())?;
        let path=state.path(name,kind.is_dir())?;
        if kind.is_dir() {fs::create_dir_all(root.join(path))?;}
        else if kind.is_symlink() || kind.is_hard_link() {
            if entry.header().size()?!=0 {return Err(invalid());}
            let target=entry.link_name_bytes().ok_or_else(invalid)?;
            let target=std::str::from_utf8(&target).map_err(|_|invalid())?;
            links.insert(path.clone(),link_target(&path,target,kind.is_symlink())?);
        }
        else {
            let size=entry.header().size()?;
            let executable=entry.header().mode()?&0o111!=0;
            state.write(root,&path,&mut entry,size,executable)?;
            regular.insert(path);
        }
    }
    // Resolve against the original archive index. Directory aliases are expanded
    // into copies only when their subtree contains no other aliases.
    let original_entries=state.seen.clone();
    let mut targets=regular.clone();
    for (name,directory) in original_entries.values() {
        if *directory {targets.insert(PathBuf::from(name));}
    }
    for path in links.keys() {
        let target=resolve_link(path,&links,&targets)?;
        if !regular.contains(&target) {
            if path.starts_with(&target) || target.starts_with(path)
                || links.keys().any(|p|p.starts_with(&target)) {
                return Err(io::Error::new(io::ErrorKind::InvalidData,format!("recursive or nested directory alias: {path:?} -> {target:?}")));
            }
            // The alias was reserved as a leaf during parsing, so no archived
            // child can exist beneath it. Promote only that exact reservation.
            let portable=path.iter().map(|p|p.to_str().unwrap_or("")).collect::<Vec<_>>().join("/");
            match state.seen.get_mut(&portable.to_ascii_lowercase()) {
                Some((name,is_dir)) if *name==portable && !*is_dir => *is_dir=true,
                _=>return Err(reason("invalid directory alias reservation")),
            }
            let dest=root.join(path);
            fs::create_dir(&dest).or_else(|e| {
                if e.kind()==io::ErrorKind::NotFound {
                    fs::create_dir_all(dest.parent().ok_or_else(invalid)?)?;
                    fs::create_dir(&dest)
                } else {Err(e)}
            })?;
            for (name,directory) in original_entries.values() {
                let original=Path::new(name);
                if original==target || !original.starts_with(&target) {continue;}
                let suffix=original.strip_prefix(&target).map_err(|_|invalid())?;
                let copy=path.join(suffix);
                // Register expanded entries to preserve collision and count limits.
                let portable=copy.iter().map(|p|p.to_str().unwrap_or("")).collect::<Vec<_>>().join("/");
                state.path(&portable,*directory)?;
                if *directory {fs::create_dir_all(root.join(&copy))?;}
                else {copy_regular(&mut state,root,original,&copy)?;}
            }
            continue;
        }
        copy_regular(&mut state,root,&target,path)?;
    }
    Ok(())
}
fn copy_regular(state:&mut Extraction,root:&Path,target:&Path,path:&Path)->io::Result<()> {
    let source=root.join(target);
    let meta=fs::symlink_metadata(&source)?;
    if !meta.is_file() {return Err(invalid());}
    #[cfg(unix)]
    let executable={use std::os::unix::fs::PermissionsExt;meta.permissions().mode()&0o111!=0};
    #[cfg(not(unix))]
    let executable=false;
    state.write(root,path,File::open(source)?,meta.len(),executable)
}
/// Extract in a fresh private temporary directory. Failed operations clean up.
/// Archive authenticity must be verified independently before calling.
pub fn extract(archive:&Path,root:&Path)->io::Result<tempfile::TempDir> {
    let name=archive.file_name().and_then(|n|n.to_str()).ok_or_else(invalid)?;
    let meta=fs::symlink_metadata(archive)?;
    if !meta.is_file() || meta.len()>1024*1024*1024 {return Err(invalid());}
    let stage=tempfile::tempdir_in(root)?;
    let file=File::open(archive)?;
    if name.ends_with(".zip") {unzip(file,stage.path())?;}
    else if name.ends_with(".tar.gz") {untar(file,stage.path())?;}
    else {return Err(invalid());}
    Ok(stage)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn rejects_paths_and_collisions() {
        for p in ["../escape","/absolute","a/../../b","a\\b","C:drive","a//b","a/CON.txt"] {
            assert!(Extraction::new().path(p,false).is_err(),"{p}");
        }
        let mut s=Extraction::new();
        assert!(s.path("jdk-21.0.13+2-jre/.metadata",false).is_ok());
        assert!(s.path("horizon/exporters/Example$Inner.class",false).is_ok());
        for p in ["horizon/../evil","horizon/CON.class","horizon/a:b","horizon/a\\b"] {
            assert!(Extraction::new().path(p,false).is_err());
        }
        assert!(s.path("jdk/bin/java",false).is_ok());
        assert!(s.path("jdk/BIN/other",false).is_err());
        assert!(s.path("jdk/bin/java",false).is_err());
        assert!(s.path("jdk/bin/java/child",false).is_err());
    }
    #[test] fn extracts_tar_and_rejects_links() {
        use std::io::Write;
        let root=tempfile::tempdir().unwrap();
        let data=Vec::new();
        let enc=flate2::write::GzEncoder::new(data,flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut header=tar::Header::new_gnu();
        header.set_size(3); header.set_mode(0o755); header.set_cksum();
        tar.append_data(&mut header,"jdk/bin/java",&b"abc"[..]).unwrap();
        let bytes=tar.into_inner().unwrap().finish().unwrap();
        let archive=root.path().join("java.tar.gz");
        File::create(&archive).unwrap().write_all(&bytes).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/bin/java")).unwrap(),b"abc");
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut header=tar::Header::new_gnu();
        header.set_entry_type(tar::EntryType::Symlink); header.set_size(0); header.set_mode(0o777);
        tar.append_link(&mut header,"jdk/link","../outside").unwrap();
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        assert!(extract(&archive,root.path()).is_err());
    }
    #[test] fn copies_internal_tar_links() {
        let root=tempfile::tempdir().unwrap();
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut h=tar::Header::new_gnu();
        h.set_entry_type(tar::EntryType::Symlink); h.set_size(0); h.set_mode(0o777);
        tar.append_link(&mut h,"jdk/lib/alias","../bin/java").unwrap();
        let mut h=tar::Header::new_gnu();
        h.set_size(3);h.set_mode(0o755);h.set_cksum();
        tar.append_data(&mut h,"jdk/bin/java",&b"abc"[..]).unwrap();
        let archive=root.path().join("java.tar.gz");
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        let alias=stage.path().join("jdk/lib/alias");
        assert!(fs::symlink_metadata(&alias).unwrap().is_file());
        assert_eq!(fs::read(alias).unwrap(),b"abc");
        for target in ["/etc/passwd","../../outside","../other/file","C:drive","a\\b"] {
            assert!(link_target(Path::new("jdk/link"),target,true).is_err(),"{target}");
        }
        assert_eq!(link_target(Path::new("jdk/link"),"jdk/bin/java",false).unwrap(),PathBuf::from("jdk/bin/java"));
    }
    #[test] fn resolves_link_chains_and_rejects_cycles() {
        let p=PathBuf::from;
        let mut links=BTreeMap::from([(p("jdk/a"),p("jdk/b")),(p("jdk/b"),p("jdk/c"))]);
        let regular=std::collections::BTreeSet::from([p("jdk/c")]);
        assert_eq!(resolve_link(Path::new("jdk/a"),&links,&regular).unwrap(),p("jdk/c"));
        links.insert(p("jdk/b"),p("jdk/a"));
        assert!(resolve_link(Path::new("jdk/a"),&links,&regular).is_err());
        links.insert(p("jdk/b"),p("jdk/missing"));
        assert!(resolve_link(Path::new("jdk/a"),&links,&regular).is_err());
    }
    #[test] fn copies_directory_alias() {
        let root=tempfile::tempdir().unwrap();
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut h=tar::Header::new_gnu();
        h.set_entry_type(tar::EntryType::Symlink);h.set_size(0);h.set_mode(0o777);
        tar.append_link(&mut h,"jdk/alias","lib").unwrap();
        let mut h=tar::Header::new_gnu();
        h.set_size(3);h.set_mode(0o644);h.set_cksum();
        tar.append_data(&mut h,"jdk/lib/nested/file",&b"abc"[..]).unwrap();
        let archive=root.path().join("java.tar.gz");
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/alias/nested/file")).unwrap(),b"abc");
    }
    #[test] fn extracts_zip() {
        use std::io::Write;
        let root=tempfile::tempdir().unwrap();
        let archive=root.path().join("java.zip");
        let mut zip=zip::ZipWriter::new(File::create(&archive).unwrap());
        zip.start_file("jdk/bin/java.exe",zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(b"abc").unwrap();
        zip.finish().unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/bin/java.exe")).unwrap(),b"abc");
    }
}
)) {return false;}
    let stem=s.split('.').next().unwrap_or("").to_ascii_uppercase();
    !matches!(stem.as_str(),"CON"|"PRN"|"AUX"|"NUL")
        && !(stem.len()==4 && (stem.starts_with("COM")||stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit())
}
fn reason(s:&'static str)->io::Error {io::Error::new(io::ErrorKind::InvalidData,s)}

const MAX_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_ENTRIES: usize = 20000;
fn invalid() -> io::Error { io::ErrorKind::InvalidData.into() }

struct Extraction {
    entries: usize,
    bytes: u64,
    seen: BTreeMap<String, (String, bool)>,
}
impl Extraction {
    fn new() -> Self { Self { entries:0, bytes:0, seen:BTreeMap::new() } }
    fn path(&mut self, raw: &str, directory: bool) -> io::Result<PathBuf> {
        self.entries += 1;
        if self.entries>MAX_ENTRIES || raw.len()>512 { return Err(invalid()); }
        let name=if directory {raw.strip_suffix('/').unwrap_or(raw)} else {raw};
        let parts:Vec<_>=name.split('/').collect();
        if parts.len()>16 || !parts.iter().all(|p|safe_component(p)) {return Err(reason("unsafe archive path component"));}
        for i in 1..=parts.len() {
            let original=parts[..i].join("/");
            let key=original.to_ascii_lowercase();
            let is_dir=i<parts.len() || directory;
            if let Some((old,old_dir))=self.seen.get(&key) {
                if old!=&original || *old_dir!=is_dir || !is_dir {return Err(io::Error::new(io::ErrorKind::InvalidData,format!("archive path collision: {original:?}")));}
            } else {self.seen.insert(key,(original,is_dir));}
        }
        let mut path=PathBuf::new();
        for p in parts {path.push(p);}
        Ok(path)
    }
    fn write(&mut self, root:&Path, path:&Path, source:impl Read, size:u64, executable:bool)->io::Result<()> {
        self.bytes=self.bytes.checked_add(size).ok_or_else(invalid)?;
        if self.bytes>MAX_BYTES {return Err(invalid());}
        let dest=root.join(path);
        fs::create_dir_all(dest.parent().ok_or_else(invalid)?)?;
        let mut file=OpenOptions::new().write(true).create_new(true).open(&dest)?;
        let actual=io::copy(&mut source.take(size+1),&mut file)?;
        if actual!=size {return Err(invalid());}
        #[cfg(unix)] {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&dest,fs::Permissions::from_mode(if executable {0o755}else{0o644}))?;
        }
        #[cfg(not(unix))]
        let _=executable;
        Ok(())
    }
}
fn unzip(reader:impl Read+Seek,root:&Path)->io::Result<()> {
    let mut zip=zip::ZipArchive::new(reader).map_err(|_|invalid())?;
    if zip.len()>MAX_ENTRIES {return Err(invalid());}
    let mut state=Extraction::new();
    for i in 0..zip.len() {
        let mut entry=zip.by_index(i).map_err(|_|invalid())?;
        let directory=entry.is_dir();
        let mode=entry.unix_mode().unwrap_or(0);
        let kind=mode & 0o170000;
        if kind!=0 && kind!=(if directory {0o040000}else{0o100000}) {return Err(reason("unsupported ZIP entry type"));}
        let path=state.path(entry.name().map_err(|_|invalid())?.as_ref(),directory)?;
        if directory {fs::create_dir_all(root.join(path))?;}
        else {
            let size=entry.size();
            state.write(root,&path,&mut entry,size,mode&0o111!=0)?;
        }
    }
    Ok(())
}
// Resolve relative symbolic links or archive-root-relative hard links.
// The first component (runtime wrapper) must never be escaped.
fn link_target(path:&Path,raw:&str,symbolic:bool)->io::Result<PathBuf> {
    if raw.is_empty() || raw.len()>512 {return Err(reason("invalid TAR link target"));}
    let mut parts:Vec<String>=if symbolic {
        path.parent().ok_or_else(invalid)?.iter().map(|p|p.to_str().unwrap_or("").to_owned()).collect()
    } else {Vec::new()};
    for part in raw.split('/') {
        match part {
            "."=>(),
            ".." if symbolic && parts.len()>1=>{parts.pop();},
            _ if safe_component(part)=>parts.push(part.to_owned()),
            _=>return Err(reason("unsafe TAR link target")),
        }
        if parts.len()>16 {return Err(invalid());}
    }
    if parts.len()<2 || path.iter().next().and_then(|p|p.to_str())!=Some(parts[0].as_str()) {
        return Err(reason("TAR link escapes runtime wrapper"));
    }
    Ok(parts.iter().collect())
}
fn resolve_link(path:&Path,links:&BTreeMap<PathBuf,PathBuf>,regular:&std::collections::BTreeSet<PathBuf>)->io::Result<PathBuf> {
    let mut current=path;
    let mut seen=std::collections::BTreeSet::new();
    for _ in 0..32 {
        if regular.contains(current){return Ok(current.to_owned());}
        if !seen.insert(current.to_owned()){return Err(reason("cyclic TAR link"));}
        current=links.get(current).map(PathBuf::as_path).ok_or_else(||io::Error::new(io::ErrorKind::InvalidData,format!("TAR link target missing: {:?} -> {:?}",path,current)))?;
    }
    Err(reason("TAR link chain too long"))
}
fn untar(reader:impl Read,root:&Path)->io::Result<()> {
    let decoder=flate2::read::GzDecoder::new(reader);
    let mut archive=tar::Archive::new(decoder);
    let mut state=Extraction::new();
    let mut links=BTreeMap::new();
    let mut regular=std::collections::BTreeSet::new();
    for item in archive.entries()? {
        let mut entry=item?;
        let kind=entry.header().entry_type();
        if !kind.is_file() && !kind.is_dir() && !kind.is_symlink() && !kind.is_hard_link() {return Err(reason("unsupported TAR entry type"));}
        let raw=entry.path_bytes();
        let name=std::str::from_utf8(&raw).map_err(|_|invalid())?;
        let path=state.path(name,kind.is_dir())?;
        if kind.is_dir() {fs::create_dir_all(root.join(path))?;}
        else if kind.is_symlink() || kind.is_hard_link() {
            if entry.header().size()?!=0 {return Err(invalid());}
            let target=entry.link_name_bytes().ok_or_else(invalid)?;
            let target=std::str::from_utf8(&target).map_err(|_|invalid())?;
            links.insert(path.clone(),link_target(&path,target,kind.is_symlink())?);
        }
        else {
            let size=entry.header().size()?;
            let executable=entry.header().mode()?&0o111!=0;
            state.write(root,&path,&mut entry,size,executable)?;
            regular.insert(path);
        }
    }
    // Resolve against the original archive index. Directory aliases are expanded
    // into copies only when their subtree contains no other aliases.
    let original_entries=state.seen.clone();
    let mut targets=regular.clone();
    for (name,directory) in original_entries.values() {
        if *directory {targets.insert(PathBuf::from(name));}
    }
    for path in links.keys() {
        let target=resolve_link(path,&links,&targets)?;
        if !regular.contains(&target) {
            if path.starts_with(&target) || target.starts_with(path)
                || links.keys().any(|p|p.starts_with(&target)) {
                return Err(io::Error::new(io::ErrorKind::InvalidData,format!("recursive or nested directory alias: {path:?} -> {target:?}")));
            }
            // The alias was reserved as a leaf during parsing, so no archived
            // child can exist beneath it. Promote only that exact reservation.
            let portable=path.iter().map(|p|p.to_str().unwrap_or("")).collect::<Vec<_>>().join("/");
            match state.seen.get_mut(&portable.to_ascii_lowercase()) {
                Some((name,is_dir)) if *name==portable && !*is_dir => *is_dir=true,
                _=>return Err(reason("invalid directory alias reservation")),
            }
            let dest=root.join(path);
            fs::create_dir(&dest).or_else(|e| {
                if e.kind()==io::ErrorKind::NotFound {
                    fs::create_dir_all(dest.parent().ok_or_else(invalid)?)?;
                    fs::create_dir(&dest)
                } else {Err(e)}
            })?;
            for (name,directory) in original_entries.values() {
                let original=Path::new(name);
                if original==target || !original.starts_with(&target) {continue;}
                let suffix=original.strip_prefix(&target).map_err(|_|invalid())?;
                let copy=path.join(suffix);
                // Register expanded entries to preserve collision and count limits.
                let portable=copy.iter().map(|p|p.to_str().unwrap_or("")).collect::<Vec<_>>().join("/");
                state.path(&portable,*directory)?;
                if *directory {fs::create_dir_all(root.join(&copy))?;}
                else {copy_regular(&mut state,root,original,&copy)?;}
            }
            continue;
        }
        copy_regular(&mut state,root,&target,path)?;
    }
    Ok(())
}
fn copy_regular(state:&mut Extraction,root:&Path,target:&Path,path:&Path)->io::Result<()> {
    let source=root.join(target);
    let meta=fs::symlink_metadata(&source)?;
    if !meta.is_file() {return Err(invalid());}
    #[cfg(unix)]
    let executable={use std::os::unix::fs::PermissionsExt;meta.permissions().mode()&0o111!=0};
    #[cfg(not(unix))]
    let executable=false;
    state.write(root,path,File::open(source)?,meta.len(),executable)
}
/// Extract in a fresh private temporary directory. Failed operations clean up.
/// Archive authenticity must be verified independently before calling.
pub fn extract(archive:&Path,root:&Path)->io::Result<tempfile::TempDir> {
    let name=archive.file_name().and_then(|n|n.to_str()).ok_or_else(invalid)?;
    let meta=fs::symlink_metadata(archive)?;
    if !meta.is_file() || meta.len()>1024*1024*1024 {return Err(invalid());}
    let stage=tempfile::tempdir_in(root)?;
    let file=File::open(archive)?;
    if name.ends_with(".zip") {unzip(file,stage.path())?;}
    else if name.ends_with(".tar.gz") {untar(file,stage.path())?;}
    else {return Err(invalid());}
    Ok(stage)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn rejects_paths_and_collisions() {
        for p in ["../escape","/absolute","a/../../b","a\\b","C:drive","a//b","a/CON.txt"] {
            assert!(Extraction::new().path(p,false).is_err(),"{p}");
        }
        let mut s=Extraction::new();
        assert!(s.path("jdk-21.0.13+2-jre/.metadata",false).is_ok());
        assert!(s.path("jdk/bin/java",false).is_ok());
        assert!(s.path("jdk/BIN/other",false).is_err());
        assert!(s.path("jdk/bin/java",false).is_err());
        assert!(s.path("jdk/bin/java/child",false).is_err());
    }
    #[test] fn extracts_tar_and_rejects_links() {
        use std::io::Write;
        let root=tempfile::tempdir().unwrap();
        let data=Vec::new();
        let enc=flate2::write::GzEncoder::new(data,flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut header=tar::Header::new_gnu();
        header.set_size(3); header.set_mode(0o755); header.set_cksum();
        tar.append_data(&mut header,"jdk/bin/java",&b"abc"[..]).unwrap();
        let bytes=tar.into_inner().unwrap().finish().unwrap();
        let archive=root.path().join("java.tar.gz");
        File::create(&archive).unwrap().write_all(&bytes).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/bin/java")).unwrap(),b"abc");
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut header=tar::Header::new_gnu();
        header.set_entry_type(tar::EntryType::Symlink); header.set_size(0); header.set_mode(0o777);
        tar.append_link(&mut header,"jdk/link","../outside").unwrap();
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        assert!(extract(&archive,root.path()).is_err());
    }
    #[test] fn copies_internal_tar_links() {
        let root=tempfile::tempdir().unwrap();
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut h=tar::Header::new_gnu();
        h.set_entry_type(tar::EntryType::Symlink); h.set_size(0); h.set_mode(0o777);
        tar.append_link(&mut h,"jdk/lib/alias","../bin/java").unwrap();
        let mut h=tar::Header::new_gnu();
        h.set_size(3);h.set_mode(0o755);h.set_cksum();
        tar.append_data(&mut h,"jdk/bin/java",&b"abc"[..]).unwrap();
        let archive=root.path().join("java.tar.gz");
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        let alias=stage.path().join("jdk/lib/alias");
        assert!(fs::symlink_metadata(&alias).unwrap().is_file());
        assert_eq!(fs::read(alias).unwrap(),b"abc");
        for target in ["/etc/passwd","../../outside","../other/file","C:drive","a\\b"] {
            assert!(link_target(Path::new("jdk/link"),target,true).is_err(),"{target}");
        }
        assert_eq!(link_target(Path::new("jdk/link"),"jdk/bin/java",false).unwrap(),PathBuf::from("jdk/bin/java"));
    }
    #[test] fn resolves_link_chains_and_rejects_cycles() {
        let p=PathBuf::from;
        let mut links=BTreeMap::from([(p("jdk/a"),p("jdk/b")),(p("jdk/b"),p("jdk/c"))]);
        let regular=std::collections::BTreeSet::from([p("jdk/c")]);
        assert_eq!(resolve_link(Path::new("jdk/a"),&links,&regular).unwrap(),p("jdk/c"));
        links.insert(p("jdk/b"),p("jdk/a"));
        assert!(resolve_link(Path::new("jdk/a"),&links,&regular).is_err());
        links.insert(p("jdk/b"),p("jdk/missing"));
        assert!(resolve_link(Path::new("jdk/a"),&links,&regular).is_err());
    }
    #[test] fn copies_directory_alias() {
        let root=tempfile::tempdir().unwrap();
        let enc=flate2::write::GzEncoder::new(Vec::new(),flate2::Compression::fast());
        let mut tar=tar::Builder::new(enc);
        let mut h=tar::Header::new_gnu();
        h.set_entry_type(tar::EntryType::Symlink);h.set_size(0);h.set_mode(0o777);
        tar.append_link(&mut h,"jdk/alias","lib").unwrap();
        let mut h=tar::Header::new_gnu();
        h.set_size(3);h.set_mode(0o644);h.set_cksum();
        tar.append_data(&mut h,"jdk/lib/nested/file",&b"abc"[..]).unwrap();
        let archive=root.path().join("java.tar.gz");
        fs::write(&archive,tar.into_inner().unwrap().finish().unwrap()).unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/alias/nested/file")).unwrap(),b"abc");
    }
    #[test] fn extracts_zip() {
        use std::io::Write;
        let root=tempfile::tempdir().unwrap();
        let archive=root.path().join("java.zip");
        let mut zip=zip::ZipWriter::new(File::create(&archive).unwrap());
        zip.start_file("jdk/bin/java.exe",zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(b"abc").unwrap();
        zip.finish().unwrap();
        let stage=extract(&archive,root.path()).unwrap();
        assert_eq!(fs::read(stage.path().join("jdk/bin/java.exe")).unwrap(),b"abc");
    }
}
