use nova_native::{required_java, benchmark};
use std::{hint::black_box, io::Read};
fn main() {
    let native_args: Vec<_> = std::env::args_os().collect();
    if native_args.get(1).is_some_and(|arg| arg == "prepare-horizon" || arg == "prepare-horizon-nightly" || arg == "launch-horizon" || arg == "launch-horizon-managed" || arg == "benchmark-horizon-cache" || arg == "check-horizon-inputs") {
        let [_, command, consent, archive, minecraft, server, output] = native_args.as_slice() else {
            horizon_preparation_usage();
        };
        if consent != "--confirmo-uso-local-autorizado" {
            horizon_preparation_usage();
        }
        use std::{io::ErrorKind, path::Path};
        use nova_native::horizon_resources as horizon;
        let (archive,minecraft,server,output)=(Path::new(archive),Path::new(minecraft),Path::new(server),Path::new(output));
        let launching=command=="launch-horizon"||command=="launch-horizon-managed";
        let result=if command=="launch-horizon-managed" {
            #[cfg(windows)]
            { managed_horizon(archive,minecraft,server,output) }
            #[cfg(not(windows))]
            { Err(ErrorKind::Unsupported.into()) }
        } else if command=="benchmark-horizon-cache" {
            let secret=ring::rand::generate::<[u8;32]>(&ring::rand::SystemRandom::new())
                .unwrap_or_else(|_|std::process::exit(1)).expose();
            let cancel=std::sync::atomic::AtomicBool::new(false);
            (||->std::io::Result<()>{
                for stage in ["cold","warm"] {
                    let start=std::time::Instant::now();
                    let report=|name|println!("NOVA_HORIZON_BENCH run={stage} stage={name} ms={}",start.elapsed().as_millis());
                    horizon::prepare_cached(archive,minecraft,server,output,&secret,&horizon::PreparationControl{cancel:&cancel,report:&report})?;
                    report("ready");
                }
                Ok(())
            })()
        } else if launching{
            #[cfg(windows)]
            { horizon::launch_session_build(archive,minecraft,server,output,true,std::io::stdin().lock()) }
            #[cfg(not(windows))]
            { Err(ErrorKind::Unsupported.into()) }
        } else if command=="check-horizon-inputs" {
            horizon::check_session_inputs(archive,minecraft,server,output)
        } else if command=="prepare-horizon-nightly" {
            horizon::prepare_session_build(archive,minecraft,server,output,true).map(drop)
        } else {
            horizon::prepare_local(archive,minecraft,server,output,true).map(drop)
        };
        let label=if launching{"NOVA_HORIZON_LAUNCH"}else if command=="check-horizon-inputs"{"NOVA_HORIZON_CHECK"}else{"NOVA_HORIZON_PREPARE"};
        if let Err(error) = result {
            let stage = nova_native::horizon_resources::preparation_failure_stage(&error);
            let child_exit=horizon::preparation_failure_child_exit(&error)
                .map_or_else(||"none".to_owned(),|code|code.to_string());
            eprintln!("{label} FAIL stage={stage} kind={:?} child_exit={child_exit}", error.kind());
            std::process::exit(match error.kind() {
                ErrorKind::Unsupported => 3,
                ErrorKind::PermissionDenied if launching => 4,
                ErrorKind::Interrupted => 5,
                ErrorKind::InvalidData | ErrorKind::InvalidInput => 2,
                _ => 1,
            });
        }
        println!("{label} PASS");
        return;
    }
    let args: Vec<String> = std::env::args().collect();
    match args.as_slice() {
        [_, command, version] if command == "java" => match required_java(version) {
            Some(major) => println!("{major}"),
            None => { eprintln!("Versión no reconocida"); std::process::exit(2); }
        },
        [_, command] if command == "verify-java-access-pipe" => {
            // One-shot private parent/child protocol. No token in argv,
            // stdout, stderr, environment variables or temporary files.
            if let Err(error)=nova_native::java_launch::verify_access_pipe(std::io::stdin().lock()){
                let code=match error.kind(){
                    std::io::ErrorKind::PermissionDenied=>3,
                    std::io::ErrorKind::InvalidInput|std::io::ErrorKind::InvalidData|std::io::ErrorKind::Unsupported=>2,
                    _=>1,
                };
                eprintln!("NOVA_ACCESS_PREFLIGHT FAIL");
                std::process::exit(code);
            }
            println!("NOVA_ACCESS_PREFLIGHT PASS");
        },
        [_, command] if command == "diagnose" => {
            let mut log = String::new();
            if std::io::stdin().take(1048577).read_to_string(&mut log).is_err() {
                eprintln!("Registro inválido"); std::process::exit(2);
            }
            match nova_native::diagnostics::analyze(&log) {
                Ok(items) => for item in items { println!("{}", item.advice()); },
                Err(_) => { eprintln!("Registro demasiado grande"); std::process::exit(2); }
            }
        },
        [_, command] if command == "smoke-modrinth" => {
            if let Err(e)=smoke_modrinth("fabric-api",false){eprintln!("Modrinth smoke: {e}");std::process::exit(1);}
        },
        [_, command] if command == "smoke-modrinth-dependencies" => {
            if let Err(e)=smoke_modrinth("modmenu",true){eprintln!("Modrinth dependency smoke: {e}");std::process::exit(1);}
        },
        [_, command] if command == "smoke-horizon-download" => {
            if let Err(e)=smoke_horizon_download(){eprintln!("Horizon download smoke: {e}");std::process::exit(1);}
        },
        [_, command] if command == "smoke-horizon-install" => {
            if let Err(e)=smoke_horizon_install(){eprintln!("Horizon installation smoke: {e}");std::process::exit(1);}
        },
        [_, command] if command == "smoke-java-launch" => {
            let result=tempfile::tempdir().and_then(|root|nova_native::java_launch::probe_managed(21,root.path()));
            if let Err(e)=result{eprintln!("Java launch preflight: {e}");std::process::exit(1);}
            println!("NOVA_JAVA_LAUNCH_PREFLIGHT PASS");
        },
        [_, command] if command == "smoke-mojang-assets" => {
            let result=tempfile::tempdir().and_then(|root|nova_native::mojang::smoke_assets(root.path()));
            match result{
                Ok((logical,unique))=>println!("NOVA_MOJANG_ASSETS PASS logical={logical} unique={unique}"),
                Err(e)=>{eprintln!("Mojang assets: {e}");std::process::exit(1);}
            }
        },
        [_, command] if command == "smoke-mojang-libraries" => {
            let result=tempfile::tempdir().and_then(|root|nova_native::mojang::smoke_full_libraries(root.path()));
            match result{
                Ok(count)=>println!("NOVA_MOJANG_LIBRARIES PASS count={count}"),
                Err(e)=>{eprintln!("Mojang full libraries: {e}");std::process::exit(1);}
            }
        },
        [_, command] if command == "smoke-mojang-cache" => {
            let result=tempfile::tempdir().and_then(|root|nova_native::mojang::smoke_cache(root.path()));
            if let Err(e)=result{eprintln!("Mojang library cache: {e}");std::process::exit(1);}
            println!("NOVA_MOJANG_CACHE PASS");
        },
        [_, command] if command == "smoke-mojang-metadata" => {
            match nova_native::mojang::resolve(){
                Ok(p)=>println!("NOVA_MOJANG_METADATA PASS version={} java={} libraries={}",p.version,p.java_major,p.libraries.len()),
                Err(e)=>{eprintln!("Mojang metadata: {e}");std::process::exit(1);}
            }
        },
        [_, command] if command == "smoke-java-class" => {
            let result=tempfile::tempdir().and_then(|root|nova_native::java_launch::smoke_class(root.path()));
            if let Err(e)=result{eprintln!("Java class smoke: {e}");std::process::exit(1);}
            println!("NOVA_JAVA_CLASS PASS");
        },
        [_, command] if command == "probe-java16" => {
            if let Err(e)=probe_java16(){eprintln!("Java 16 probe: {e}");std::process::exit(1);}
        },
        [_, command] if command == "smoke-temurin" => {
            if let Err(e) = smoke_temurin(21) {
                eprintln!("Temurin smoke: {e}"); std::process::exit(1);
            }
        },
        [_, command, major] if command == "smoke-temurin" => {
            let result=major.parse::<u8>().map_err(|_|std::io::Error::other("invalid Java major")).and_then(smoke_temurin);
            if let Err(e)=result {eprintln!("Temurin smoke: {e}");std::process::exit(1);}
        },
        [_, command] if command == "benchmark" => {
            use sha2::{Digest, Sha256};
            let data = vec![0x5au8; 8 * 1024 * 1024];
            for _ in 0..3 { black_box(Sha256::digest(&data)); }
            let values = benchmark::samples(21, || { black_box(Sha256::digest(black_box(&data))); });
            let median = benchmark::median(&values).unwrap().as_secs_f64();
            println!("SHA256 bytes=8388608 samples=21 median_ms={:.3} throughput_MiB_s={:.2}", median*1000.0, 8.0/median.max(f64::EPSILON));
        },
        _ => { eprintln!("Uso: nova-native java VERSION | diagnose | benchmark | smoke-temurin [MAJOR] | smoke-modrinth | smoke-modrinth-dependencies | probe-java16 | smoke-horizon-download | smoke-horizon-install | prepare-horizon"); std::process::exit(2); }
    }
}

#[cfg(windows)]
fn managed_horizon(archive:&std::path::Path,minecraft:&std::path::Path,server:&std::path::Path,root:&std::path::Path)->std::io::Result<()>{
    use std::{io, sync::{Arc,atomic::{AtomicBool,Ordering}}};
    let start=std::time::Instant::now();
    let report=|stage|println!("NOVA_HORIZON_PROGRESS stage={stage} ms={}",start.elapsed().as_millis());
    let mut secret=[0;32];
    let mut length=[0;4];
    let mut input=io::stdin();
    input.read_exact(&mut secret)?;
    input.read_exact(&mut length)?;
    let length=u32::from_be_bytes(length) as usize;
    if !(1..=32768).contains(&length){return Err(io::ErrorKind::InvalidData.into());}
    let mut payload=vec![0;length];
    input.read_exact(&mut payload)?;
    let cancel=Arc::new(AtomicBool::new(false));
    let signal=Arc::clone(&cancel);
    std::thread::spawn(move||{
        // The trusted parent owns the only writer. Closing it cancels the
        // operation, including if Electron quits or loses the connection.
        let _=input.read(&mut [0;1]);
        signal.store(true,Ordering::Relaxed);
    });
    let result=nova_native::horizon_resources::launch_cached(archive,minecraft,server,root,&payload[..],&secret,
        &nova_native::horizon_resources::PreparationControl{cancel:&cancel,report:&report});
    payload.fill(0);
    secret.fill(0);
    result
}

fn horizon_preparation_usage() -> ! {
    eprintln!("Uso: nova-native check-horizon-inputs|prepare-horizon|prepare-horizon-nightly|launch-horizon --confirmo-uso-local-autorizado ARCHIVO_HORIZON DIRECTORIO_MINECRAFT JAR_SERVIDOR DIRECTORIO_PRIVADO");
    std::process::exit(2);
}

fn probe_java16()->std::io::Result<()> {
    let releases=nova_native::adoptium::latest(16)?;
    if releases.is_empty() {
        println!("NOVA_JAVA16 UNAVAILABLE: no compatible verified provider package");
        return Ok(());
    }
    smoke_temurin(16)
}
fn smoke_temurin(major:u8) -> std::io::Result<()> {
    use std::io::{Error, ErrorKind};
    let root = tempfile::tempdir()?;
    let releases = nova_native::adoptium::latest(major).map_err(|e| Error::other(format!("catalog: {e}")))?;
    let release = releases.first().ok_or_else(|| Error::new(ErrorKind::NotFound, "no compatible Temurin JRE"))?;
    println!("Java package: {} declared_bytes={:?}", release.binary.package.name, if release.binary.package.size==0 {None}else{Some(release.binary.package.size)});
    let runtime = nova_native::adoptium::install(release, root.path())
        .map_err(|e| Error::other(format!("install: {e}")))?;
    if runtime.major != major { return Err(Error::other("wrong runtime major")); }
    let output = std::process::Command::new(&runtime.executable)
        .env_remove("JAVA_TOOL_OPTIONS").env_remove("_JAVA_OPTIONS").env_remove("JDK_JAVA_OPTIONS")
        .current_dir(root.path()).arg("-version").output()?;
    let version = String::from_utf8_lossy(&output.stderr);
    if !output.status.success() || !version.contains(&format!("version \"{}.",if major==8 {"1.8".to_owned()}else{major.to_string()})) {
        return Err(Error::other("java -version failed"));
    }
    println!("NOVA_TEMURIN_SMOKE PASS Java {major}");
    Ok(())
}

fn smoke_modrinth(project:&str,require_dependency:bool)->std::io::Result<()> {
    use nova_native::{providers,mods::Requirement};
    let root=tempfile::tempdir()?;
    let catalog=providers::dependency_catalog(project,"1.21.1","fabric")?;
    let first=catalog.first().ok_or_else(||std::io::Error::other("no compatible mod release"))?;
    let chosen=providers::resolve_catalog(&catalog,&[Requirement{id:first.project_id.clone(),versions:vec![]}],"1.21.1","fabric")?;
    if require_dependency && chosen.len()<2 {return Err(std::io::Error::other("expected external required dependency"));}
    println!("Modrinth {project}: selected {} packages",chosen.len());
    let directory=providers::install_selection(&catalog,&chosen,root.path(),"mods")?;
    use sha2::{Digest,Sha256};
    for i in chosen {
        let file=providers::primary_jar(&catalog[i]).ok_or_else(||std::io::Error::other("missing primary jar"))?;
        let bytes=std::fs::read(directory.join(&file.filename))?;
        let digest=format!("{:x}",Sha256::digest(&bytes));
        let repair=tempfile::tempdir()?;
        let path=nova_native::download::download_resumable(&file.url,&["cdn.modrinth.com"],repair.path(),"fixture.jar",&digest,file.size)?;
        if std::fs::read(&path)?!=bytes {return Err(std::io::Error::other("download differs"));}
        std::fs::write(&path,b"corrupt")?;
        nova_native::download::download_resumable(&file.url,&["cdn.modrinth.com"],repair.path(),"fixture.jar",&digest,file.size)?;
        if std::fs::read(path)?!=bytes {return Err(std::io::Error::other("repair differs"));}
    }
    println!("NOVA_MODRINTH_SMOKE PASS {project}");
    Ok(())
}

fn smoke_horizon_download()->std::io::Result<()> {
    let root=tempfile::tempdir()?;
    let a=nova_native::horizon::asset_for(std::env::consts::OS,std::env::consts::ARCH)
        .ok_or(std::io::ErrorKind::Unsupported)?;
    let path=nova_native::horizon::download(root.path(),true)?;
    use sha2::{Digest,Sha256};
    let bytes=std::fs::read(path)?;
    if bytes.len() as u64!=a.size||format!("{:x}",Sha256::digest(&bytes))!=a.sha256 {
        return Err(std::io::Error::other("Horizon archive verification failed"));
    }
    println!("NOVA_HORIZON_DOWNLOAD PASS {} {} bytes={}",nova_native::horizon::TAG,a.name,a.size);
    Ok(())
}

fn smoke_horizon_install()->std::io::Result<()> {
    let root=tempfile::tempdir()?;
    let archive=nova_native::horizon::download(root.path(),true)?;
    let runtimes=root.path().join("runtimes");
    std::fs::create_dir(&runtimes)?;
    let installed=nova_native::horizon::install(&archive,&runtimes,true)?;
    if !installed.starts_with(&runtimes)||!installed.is_dir(){
        return Err(std::io::Error::other("Horizon installation escaped root"));
    }
    if nova_native::horizon::install(&archive,&runtimes,true).unwrap_err().kind()!=std::io::ErrorKind::AlreadyExists {
        return Err(std::io::Error::other("Horizon overwrite guard failed"));
    }
    for entry in std::fs::read_dir(&installed)?.take(32){
        println!("Horizon root entry: {:?}",entry?.file_name());
    }
    println!("NOVA_HORIZON_INSTALL PASS");
    nova_native::horizon::smoke_client(&archive,root.path(),true)?;
    println!("NOVA_HORIZON_PROCESS PASS");
    Ok(())
}
