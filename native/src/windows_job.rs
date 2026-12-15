//! Windows-only bounded probe. Create suspended, assign to job, then resume.
use std::{ffi::{OsStr,OsString},io,mem::{size_of,zeroed},os::windows::{ffi::OsStrExt,process::ExitStatusExt},path::Path,process::ExitStatus,ptr::{null,null_mut},time::Duration};
use windows_sys::Win32::{
    Foundation::{CloseHandle,DuplicateHandle,DUPLICATE_SAME_ACCESS,HANDLE,WAIT_OBJECT_0,WAIT_TIMEOUT},
    System::{
        JobObjects::{CreateJobObjectW,SetInformationJobObject,AssignProcessToJobObject,TerminateJobObject,JobObjectExtendedLimitInformation,JOBOBJECT_EXTENDED_LIMIT_INFORMATION,JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE},
        Threading::{CreateProcessW,ResumeThread,TerminateProcess,WaitForSingleObject,GetExitCodeProcess,PROCESS_INFORMATION,CREATE_SUSPENDED,CREATE_NO_WINDOW,CREATE_UNICODE_ENVIRONMENT,GetCurrentProcess,STARTUPINFOEXW,STARTF_USESTDHANDLES,EXTENDED_STARTUPINFO_PRESENT,InitializeProcThreadAttributeList,UpdateProcThreadAttribute,DeleteProcThreadAttributeList,PROC_THREAD_ATTRIBUTE_HANDLE_LIST},
    },
};

struct Handle(HANDLE);
impl Drop for Handle{
    fn drop(&mut self){unsafe{CloseHandle(self.0);}}
}
// Backing storage is pointer-aligned and lives until the attribute list is deleted.
struct Attributes {
    storage:Vec<usize>,
}
impl Attributes {
    fn new(handles:&mut [HANDLE])->io::Result<Self>{
        let mut bytes=0usize;
        unsafe{InitializeProcThreadAttributeList(null_mut(),1,0,&mut bytes);}
        if bytes==0{return Err(io::Error::last_os_error());}
        let mut storage=vec![0usize;bytes.div_ceil(size_of::<usize>())];
        let list=storage.as_mut_ptr().cast();
        if unsafe{InitializeProcThreadAttributeList(list,1,0,&mut bytes)}==0{return Err(io::Error::last_os_error());}
        let mut attrs=Self{storage};
        if unsafe{UpdateProcThreadAttribute(attrs.ptr(),0,PROC_THREAD_ATTRIBUTE_HANDLE_LIST as usize,handles.as_mut_ptr().cast(),std::mem::size_of_val(handles),null_mut(),null_mut())}==0{
            return Err(io::Error::last_os_error());
        }
        Ok(attrs)
    }
    fn ptr(&mut self)->windows_sys::Win32::System::Threading::LPPROC_THREAD_ATTRIBUTE_LIST{
        self.storage.as_mut_ptr().cast()
    }
}
impl Drop for Attributes{
    fn drop(&mut self){unsafe{DeleteProcThreadAttributeList(self.ptr());}}
}
// Java expects usable standard handles even for a console-less process.
fn inherited_handle(file:&impl std::os::windows::io::AsRawHandle)->io::Result<Handle>{
    let mut raw=null_mut();
    unsafe{
        let current=GetCurrentProcess();
        if DuplicateHandle(current,file.as_raw_handle(),current,&mut raw,0,1,DUPLICATE_SAME_ACCESS)==0{
            return Err(io::Error::last_os_error());
        }
    }
    Ok(Handle(raw))
}
fn wide(s:&OsStr)->io::Result<Vec<u16>>{
    let v:Vec<_>=s.encode_wide().collect();
    if v.contains(&0){return Err(io::ErrorKind::InvalidInput.into());}
    Ok(v)
}
// Standard Windows CRT argument escaping, always quote each argument.
fn quote(s:&OsStr,out:&mut Vec<u16>)->io::Result<()>{
    out.push(34);
    let mut slashes=0;
    for c in wide(s)?{
        if c==92{slashes+=1;continue;}
        if c==34{out.extend(std::iter::repeat(92).take(slashes*2+1));}
        else{out.extend(std::iter::repeat(92).take(slashes));}
        slashes=0;
        out.push(c);
    }
    out.extend(std::iter::repeat(92).take(slashes*2));
    out.push(34);
    Ok(())
}
fn terminated(s:&OsStr)->io::Result<Vec<u16>>{
    let mut v=wide(s)?;v.push(0);Ok(v)
}
fn environment(working:&Path,java_home:Option<&Path>)->io::Result<Vec<u16>>{
    // Allow only OS/runtime essentials, not CI tokens or arbitrary JVM flags.
    let allowed=["SYSTEMROOT","WINDIR","SYSTEMDRIVE","TEMP","TMP","USERPROFILE","LOCALAPPDATA","APPDATA","PROGRAMDATA","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMW6432","PATH","PATHEXT","COMSPEC"];
    let mut vars:Vec<(OsString,OsString)>=std::env::vars_os().filter(|(k,_)|allowed.contains(&k.to_string_lossy().to_ascii_uppercase().as_str())).collect();
    vars.push(("HORIZON_HOME".into(),working.as_os_str().to_owned()));
    if let Some(home)=java_home{
        let home=conventional_path(home);
        vars.retain(|(k,_)|!k.eq_ignore_ascii_case("PATH"));
        let system=std::env::var_os("SystemRoot").ok_or(io::ErrorKind::NotFound)?;
        let system=Path::new(&system);
        if !system.is_absolute(){return Err(io::ErrorKind::InvalidInput.into());}
        let path=std::env::join_paths([home.join("bin"),system.join("System32"),system.to_owned()]).map_err(|_|io::ErrorKind::InvalidInput)?;
        vars.push(("PATH".into(),path));
        vars.push(("JAVA_HOME".into(),home.into_os_string()));
    }
    vars.sort_by_key(|(k,_)|k.to_string_lossy().to_ascii_uppercase());
    let mut out=Vec::new();
    for (k,v) in vars{out.extend(wide(&k)?);out.push(61);out.extend(wide(&v)?);out.push(0);}
    out.push(0);
    Ok(out)
}
// Java's native launcher uses Win32/CRT path handling. For ordinary local
// drive paths, remove the verbatim namespace only when the path fits MAX_PATH
// and resolves to exactly the same canonical file/directory. Keep long and UNC
// paths unchanged rather than silently truncating or redirecting them.
fn conventional_path(path:&Path)->std::path::PathBuf{
    let original:Vec<u16>=path.as_os_str().encode_wide().collect();
    if original.len()<260 && original.starts_with(&[92,92,63,92])
        && original.len()>=7 && original[5]==58 && original[6]==92
        && ((65..=90).contains(&original[4])||(97..=122).contains(&original[4])){
        use std::os::windows::ffi::OsStringExt;
        let candidate=std::path::PathBuf::from(OsString::from_wide(&original[4..]));
        if std::fs::canonicalize(&candidate).ok().as_deref()==Some(path){
            return candidate;
        }
    }
    path.to_owned()
}
#[cfg(test)]
fn probe(executable:&Path,working:&Path,args:&[&str],timeout:Duration)->io::Result<ExitStatus>{
    let args:Vec<OsString>=args.iter().map(|s|OsString::from(*s)).collect();
    run(executable,working,&args,timeout,None)
}
pub(super) fn run(executable:&Path,working:&Path,args:&[OsString],timeout:Duration,java_home:Option<&Path>)->io::Result<ExitStatus>{
    run_with_input(executable,working,args,timeout,java_home,None)
}

pub(super) fn run_with_input(executable:&Path,working:&Path,args:&[OsString],timeout:Duration,java_home:Option<&Path>,input:Option<Vec<u8>>)->io::Result<ExitStatus>{
    run_controlled(executable,working,args,timeout,java_home,input,None,&||{})
}

pub(super) fn run_controlled(executable:&Path,working:&Path,args:&[OsString],timeout:Duration,java_home:Option<&Path>,input:Option<Vec<u8>>,cancel:Option<&std::sync::atomic::AtomicBool>,started:&dyn Fn())->io::Result<ExitStatus>{
    if let Some(cancel)=cancel{crate::horizon_cache::checkpoint(cancel)?;}
    if !executable.extension().is_some_and(|e|e.eq_ignore_ascii_case("exe")){return Err(io::ErrorKind::InvalidInput.into());}
    let executable=conventional_path(executable);
    let working=conventional_path(working);
    let app=terminated(executable.as_os_str())?;
    let cwd=terminated(working.as_os_str())?;
    let mut cmd=Vec::new();
    quote(executable.as_os_str(),&mut cmd)?;
    for arg in args{cmd.push(32);quote(arg.as_os_str(),&mut cmd)?;}
    cmd.push(0);
    if cmd.len()>32767{return Err(io::ErrorKind::InvalidInput.into());}
    let env=environment(&working,java_home)?;
    // SAFETY: unnamed, non-inheritable job; all handles owned by RAII guards.
    unsafe{
        let raw=CreateJobObjectW(null(),null());
        if raw.is_null(){return Err(io::Error::last_os_error());}
        let job=Handle(raw);
        let mut limits:JOBOBJECT_EXTENDED_LIMIT_INFORMATION=zeroed();
        limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        if SetInformationJobObject(job.0,JobObjectExtendedLimitInformation,(&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32)==0{
            return Err(io::Error::last_os_error());
        }
        let null_file=std::fs::OpenOptions::new().read(true).write(true).open("NUL")?;
        let nul=inherited_handle(&null_file)?;
        let (stdin_reader,stdin_writer)=std::io::pipe()?;
        let stdin=if input.is_some(){Some(inherited_handle(&stdin_reader)?)}else{None};
        drop(stdin_reader);
        // Only the known, verified Java version probe captures diagnostics.
        let diagnostic=executable.file_name().is_some_and(|n|n.eq_ignore_ascii_case("java.exe")) && args.len()==1 && args[0]=="-version";
        let (mut reader,writer)=std::io::pipe()?;
        let stderr=if diagnostic{Some(inherited_handle(&writer)?)}else{None};
        let mut inherited=vec![nul.0];
        if let Some(h)=&stderr{inherited.push(h.0);}
        if let Some(h)=&stdin{inherited.push(h.0);}
        let mut attrs=Attributes::new(&mut inherited)?;
        let mut startup:STARTUPINFOEXW=zeroed();
        startup.StartupInfo.cb=size_of::<STARTUPINFOEXW>() as u32;
        startup.StartupInfo.dwFlags=STARTF_USESTDHANDLES;
        startup.StartupInfo.hStdInput=stdin.as_ref().map_or(nul.0,|h|h.0);
        startup.StartupInfo.hStdOutput=stderr.as_ref().map_or(nul.0,|h|h.0);
        startup.StartupInfo.hStdError=stderr.as_ref().map_or(nul.0,|h|h.0);
        startup.lpAttributeList=attrs.ptr();
        let mut info:PROCESS_INFORMATION=zeroed();
        let is_game=input.is_some();
        let window_flags=if is_game{0}else{CREATE_NO_WINDOW};
        if CreateProcessW(app.as_ptr(),cmd.as_mut_ptr(),null(),null(),1,CREATE_SUSPENDED|window_flags|CREATE_UNICODE_ENVIRONMENT|EXTENDED_STARTUPINFO_PRESENT,env.as_ptr().cast(),cwd.as_ptr(),&startup.StartupInfo,&mut info)==0{
            return Err(io::Error::last_os_error());
        }
        let process=Handle(info.hProcess);
        let thread=Handle(info.hThread);
        // Fail closed while still suspended: no untracked code has executed.
        if AssignProcessToJobObject(job.0,process.0)==0{
            let error=io::Error::last_os_error();
            TerminateProcess(process.0,1);
            WaitForSingleObject(process.0,5000);
            return Err(error);
        }
        // Drop all parent write ends and drain the pipe before resuming.
        drop(attrs);
        drop(stderr);
        drop(writer);
        drop(stdin);
        let input_writer=input.map(|mut payload|std::thread::spawn(move||{
            use std::io::Write;
            let result=(&stdin_writer).write_all(&payload);
            payload.fill(0);
            result
        }));
        let output=std::thread::spawn(move||{
            use std::io::Read;
            let mut captured=Vec::new();
            let mut buffer=[0u8;1024];
            while let Ok(n)=reader.read(&mut buffer){
                if n==0{break;}
                let keep=n.min(4096usize.saturating_sub(captured.len()));
                captured.extend_from_slice(&buffer[..keep]);
            }
            captured
        });
        if let Some(cancel)=cancel{crate::horizon_cache::checkpoint(cancel)?;}
        if ResumeThread(thread.0)==u32::MAX{return Err(io::Error::last_os_error());}
        started();
        // Once a game has started, let its window handle normal shutdown.
        // Cancellation still supervises the preparation jobs.
        let cancel=if is_game{None}else{cancel};
        let start=std::time::Instant::now();
        loop {
        let remaining=timeout.saturating_sub(start.elapsed());
        let cancelled=cancel.is_some_and(|flag|crate::horizon_cache::checkpoint(flag).is_err());
        let wait=if cancel.is_some(){remaining.min(Duration::from_millis(100))}else{remaining};
        match WaitForSingleObject(process.0,if cancelled{0}else{wait.as_millis() as u32}){
            WAIT_OBJECT_0=>{
                let mut code=0;
                if GetExitCodeProcess(process.0,&mut code)==0{return Err(io::Error::last_os_error());}
                // Close the job before reading diagnostics; no child keeps the pipe open.
                drop(job);
                if let Some(writer)=input_writer{
                    let write_result=writer.join().map_err(|_|io::Error::other("Session pipe failed"));
                    if code==0{write_result??;}
                }
                if diagnostic && code!=0{
                    // Do not wait indefinitely for a pipe reader.
                    let start=std::time::Instant::now();
                    while !output.is_finished() && start.elapsed()<Duration::from_secs(2){
                        std::thread::sleep(Duration::from_millis(10));
                    }
                    if output.is_finished(){
                        let bytes=output.join().unwrap_or_default();
                        let message:String=String::from_utf8_lossy(&bytes).chars().map(|c|if c.is_control(){' '}else{c}).collect();
                        return Err(io::Error::other(format!("Java version probe exit {code}: {message}")));
                    }
                }
                return Ok(ExitStatus::from_raw(code));
            },
            WAIT_TIMEOUT if !cancelled && start.elapsed()<timeout=>continue,
            WAIT_TIMEOUT=>{
                if TerminateJobObject(job.0,1)==0{return Err(io::Error::last_os_error());}
                if WaitForSingleObject(process.0,5000)!=WAIT_OBJECT_0{return Err(io::Error::other("Job termination not confirmed"));}
                return Err(if cancelled{io::ErrorKind::Interrupted}else{io::ErrorKind::TimedOut}.into());
            },
            _=>return Err(io::Error::last_os_error()),
        }
        }
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn conventional_path_preserves_identity(){
        let dir=tempfile::tempdir().unwrap();
        let canonical=dir.path().canonicalize().unwrap();
        let conventional=conventional_path(&canonical);
        assert_eq!(conventional.canonicalize().unwrap(),canonical);
        let units:Vec<u16>=canonical.as_os_str().encode_wide().collect();
        if units.len()<260 && units.starts_with(&[92,92,63,92]) && units.get(5)==Some(&58){
            assert!(!conventional.as_os_str().encode_wide().collect::<Vec<_>>().starts_with(&[92,92,63,92]));
        }
    }
    #[test] fn quotes_spaces_and_backslashes(){
        let mut out=Vec::new();
        quote(OsStr::new("a b"),&mut out).unwrap();
        assert_eq!(String::from_utf16(&out).unwrap(),"\"a b\"");
        out.clear();
        quote(OsStr::new("a\\"),&mut out).unwrap();
        assert_eq!(String::from_utf16(&out).unwrap(),"\"a\\\\\"");
        assert!(wide(OsStr::new("a\0b")).is_err());
    }
    // Spawn the current test executable as a controlled fixture; it creates
    // a grandchild using the same executable and waits for a readiness marker.
    // Only the fixture selected via the exact test name reads these markers.
    #[test] fn job_fixture(){
        let cwd=std::env::current_dir().unwrap();
        if !cwd.join("nova-job-fixture.flag").is_file(){return;}
        if cwd.join("grandchild-started").is_file(){
            std::thread::sleep(Duration::from_secs(4));
            std::fs::write(cwd.join("grandchild-survived"),b"unexpected").unwrap();
            return;
        }
        std::fs::write(cwd.join("grandchild-started"),b"ready").unwrap();
        let mut child=std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact","process::windows_job::tests::job_fixture","--nocapture"])
            .current_dir(&cwd).spawn().unwrap();
        let _=child.wait();
    }
    #[test] fn job_timeout_stops_descendant(){
        let dir=tempfile::tempdir().unwrap();
        let cwd=dir.path().canonicalize().unwrap();
        std::fs::write(cwd.join("nova-job-fixture.flag"),b"fixture").unwrap();
        let exe=std::env::current_exe().unwrap().canonicalize().unwrap();
        let result=probe(&exe,&cwd,&["--exact","process::windows_job::tests::job_fixture","--nocapture"],Duration::from_secs(2));
        assert_eq!(result.unwrap_err().kind(),io::ErrorKind::TimedOut);
        assert!(cwd.join("grandchild-started").is_file(),"fixture did not start");
        std::thread::sleep(Duration::from_secs(5));
        assert!(!cwd.join("grandchild-survived").exists(),"descendant escaped job");
    }
    #[test] fn timeout_fixture(){
        if Path::new("nova-timeout-fixture.flag").is_file(){
            std::thread::sleep(Duration::from_secs(2));
        }
    }
    #[test] fn job_times_out_running_process(){
        let dir=tempfile::tempdir().unwrap();
        let cwd=dir.path().canonicalize().unwrap();
        std::fs::write(cwd.join("nova-timeout-fixture.flag"),b"fixture").unwrap();
        let exe=std::env::current_exe().unwrap().canonicalize().unwrap();
        let args=["--exact","process::windows_job::tests::timeout_fixture"];
        assert_eq!(probe(&exe,&cwd,&args,Duration::from_millis(100)).unwrap_err().kind(),io::ErrorKind::TimedOut);
    }
    #[test] fn job_stops_when_cancellation_is_requested(){
        let dir=tempfile::tempdir().unwrap();
        let cwd=dir.path().canonicalize().unwrap();
        std::fs::write(cwd.join("nova-timeout-fixture.flag"),b"fixture").unwrap();
        let exe=std::env::current_exe().unwrap().canonicalize().unwrap();
        let args=["--exact".into(),"process::windows_job::tests::timeout_fixture".into()];
        let cancel=std::sync::atomic::AtomicBool::new(false);
        let result=run_controlled(&exe,&cwd,&args,Duration::from_secs(10),None,None,Some(&cancel),
            &||cancel.store(true,std::sync::atomic::Ordering::Relaxed));
        assert_eq!(result.unwrap_err().kind(),io::ErrorKind::Interrupted);
    }
    #[test] fn stdin_fixture(){
        use std::io::Read;
        if !Path::new("nova-stdin-fixture.flag").is_file(){return;}
        let mut content=String::new();
        std::io::stdin().read_to_string(&mut content).unwrap();
        assert_eq!(content,"pipe fixture");
        assert_eq!(std::env::args().filter(|arg|arg.contains("pipe fixture")).count(),0);
    }
    #[test] fn job_delivers_stdin_and_closes_pipe(){
        let dir=tempfile::tempdir().unwrap();
        let cwd=dir.path().canonicalize().unwrap();
        std::fs::write(cwd.join("nova-stdin-fixture.flag"),b"fixture").unwrap();
        let exe=std::env::current_exe().unwrap().canonicalize().unwrap();
        let args=["--exact".into(),"process::windows_job::tests::stdin_fixture".into()];
        let status=run_with_input(&exe,&cwd,&args,Duration::from_secs(10),None,Some(b"pipe fixture".to_vec())).unwrap();
        assert!(status.success());
    }
}
