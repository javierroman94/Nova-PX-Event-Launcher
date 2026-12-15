//! Internal bounded process probe. Not exposed to renderer or imported profiles.
use std::{io,path::Path,process::ExitStatus,time::Duration};
#[cfg(not(windows))]
use std::{process::{Command,Stdio},time::Instant,thread};

/// Run a fixed, caller-approved command in a private working directory.
/// Discard output, avoid shell interpretation, remove injection variables.
/// Unix timeouts signal the child's process group; Windows uses a Job Object.
/// Not a sandbox: descendants can leave a process group.
pub(crate) fn probe(executable:&Path,working:&Path,args:&[&str],timeout:Duration)->io::Result<ExitStatus>{
    if timeout>Duration::from_secs(60){return Err(io::ErrorKind::InvalidInput.into());}
    let args:Vec<std::ffi::OsString>=args.iter().map(|s|std::ffi::OsString::from(*s)).collect();
    run(executable,working,&args,timeout,None)
}

/// Internal runner for native preparation. No renderer supplied commands.
/// The Java home is provided only by a verified, freshly installed runtime.
pub(crate) fn run(executable:&Path,working:&Path,args:&[std::ffi::OsString],timeout:Duration,java_home:Option<&Path>)->io::Result<ExitStatus>{
    if !executable.is_absolute()||!working.is_absolute()||timeout.is_zero()||timeout>Duration::from_secs(4*3600){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    if !std::fs::symlink_metadata(executable)?.is_file()||!std::fs::symlink_metadata(working)?.is_dir(){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    if let Some(home)=java_home{
        if !home.is_absolute()||!std::fs::symlink_metadata(home)?.is_dir(){return Err(io::ErrorKind::InvalidInput.into());}
    }
    #[cfg(windows)]
    { return windows_job::run(executable,working,args,timeout,java_home); }
    #[cfg(not(windows))]
    {
    let mut command=Command::new(executable);
    command.args(args).current_dir(working).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    for key in ["JAVA_TOOL_OPTIONS","_JAVA_OPTIONS","JDK_JAVA_OPTIONS","CLASSPATH","LD_PRELOAD","LD_LIBRARY_PATH","DYLD_INSERT_LIBRARIES","DYLD_LIBRARY_PATH","RUST_LOG","HORIZON_HOME"]{
        command.env_remove(key);
    }
    command.env("HORIZON_HOME",working);
    if let Some(home)=java_home{
        command.env("JAVA_HOME",home);
        let mut dirs=vec![home.join("bin")];
        dirs.extend([std::path::PathBuf::from("/usr/bin"),std::path::PathBuf::from("/bin")]);
        command.env("PATH",std::env::join_paths(dirs).map_err(|_|io::ErrorKind::InvalidInput)?);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    let mut child=command.spawn()?;
    let started=Instant::now();
    loop {
        match exited(&mut child){
            Ok(true)=>{
                #[cfg(unix)]
                {
                    let cleanup=stop_group(&child);
                    let status=child.wait()?;
                    // Darwin may reject a signal to a group whose leader is already a zombie.
                    // Only tolerate this after waitid has confirmed exit; never on timeout.
                    if let Err(e)=cleanup{
                        if !(cfg!(target_os="macos")&&e.raw_os_error()==Some(libc::EPERM)){
                            return Err(e);
                        }
                    }
                    return Ok(status);
                }
                #[cfg(not(unix))]
                return child.wait();
            },
            Ok(false) if started.elapsed()<timeout=>thread::sleep(Duration::from_millis(25)),
            Ok(false)=>{
                stop(&mut child)?;
                child.wait()?;
                return Err(io::ErrorKind::TimedOut.into());
            },
            Err(e)=>{
                // ECHILD can indicate an external reaper; never signal a reused PID.
                #[cfg(unix)]
                if e.raw_os_error()==Some(libc::ECHILD){return Err(e);}
                if stop(&mut child).is_ok(){let _=child.wait();}
                return Err(e);
            }
        }
    }
    }
}
#[cfg(unix)]
fn exited(child:&mut std::process::Child)->io::Result<bool>{
    // WNOWAIT leaves the exited group leader unreaped, preventing PID reuse
    // until we have signalled its process group and then called Child::wait.
    let mut info:libc::siginfo_t=unsafe{std::mem::zeroed()};
    loop{
        let result=unsafe{libc::waitid(libc::P_PID,child.id() as libc::id_t,&mut info,libc::WEXITED|libc::WNOHANG|libc::WNOWAIT)};
        if result==0{return Ok(unsafe{info.si_pid()}!=0);}
        let error=io::Error::last_os_error();
        if error.kind()!=io::ErrorKind::Interrupted{return Err(error);}
    }
}
#[cfg(all(not(windows),not(unix)))]
fn exited(child:&mut std::process::Child)->io::Result<bool>{Ok(child.try_wait()?.is_some())}
#[cfg(unix)]
fn stop_group(child:&std::process::Child)->io::Result<()>{
    let pid=i32::try_from(child.id()).map_err(|_|io::ErrorKind::InvalidData)?;
    if pid<=1{return Err(io::ErrorKind::InvalidData.into());}
    // Only signal while the group leader is still unreaped.
    if unsafe{libc::kill(-pid,libc::SIGKILL)}==0{return Ok(());}
    let error=io::Error::last_os_error();
    if error.raw_os_error()==Some(libc::ESRCH){return Ok(());}
    Err(error)
}
#[cfg(not(windows))]
fn stop(child:&mut std::process::Child)->io::Result<()>{
    #[cfg(unix)]
    {stop_group(child)}
    #[cfg(not(unix))]
    {child.kill()}
}
#[cfg(windows)]
#[path="windows_job.rs"]
mod windows_job;

#[cfg(windows)]
pub(crate) fn run_game_with_session(executable:&Path,instance:&Path,args:&[std::ffi::OsString],session:Vec<u8>)->io::Result<ExitStatus>{
    if !executable.is_absolute()||!instance.is_absolute()||session.is_empty()||session.len()>32768{
        return Err(io::ErrorKind::InvalidInput.into());
    }
    windows_job::run_with_input(executable,instance,args,Duration::from_secs(4*3600),None,Some(session))
}

#[cfg(windows)]
pub(crate) fn run_horizon_controlled(
    executable:&Path,working:&Path,args:&[std::ffi::OsString],timeout:Duration,java_home:Option<&Path>,
    session:Option<Vec<u8>>,cancel:&std::sync::atomic::AtomicBool,started:&dyn Fn(),
)->io::Result<ExitStatus>{
    if !std::fs::symlink_metadata(executable)?.is_file() || !std::fs::symlink_metadata(working)?.is_dir()
        || !executable.is_absolute() || !working.is_absolute()
        || session.as_ref().is_some_and(|bytes|bytes.is_empty()||bytes.len()>32768) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    windows_job::run_controlled(executable,working,args,timeout,java_home,session,Some(cancel),started)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[cfg(unix)]
    #[test] fn timeout_stops_process_group(){
        use std::os::unix::process::CommandExt;
        let dir=tempfile::tempdir().unwrap();
        let path=dir.path().join("survived");
        // The shell and its background child share a newly created group.
        // If only the shell is killed, the child writes the sentinel later.
        let mut command=Command::new("/bin/sh");
        command.args(["-c","(sleep 1; printf survived > survived) & wait"])
            .current_dir(dir.path()).process_group(0)
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        let mut child=command.spawn().unwrap();
        thread::sleep(Duration::from_millis(200));
        assert!(child.try_wait().unwrap().is_none());
        stop(&mut child).unwrap();
        assert!(!child.wait().unwrap().success());
        thread::sleep(Duration::from_millis(1200));
        assert!(!path.exists());
    }
    #[cfg(unix)]
    #[test] fn ordinary_exit_preserves_status(){
        let dir=tempfile::tempdir().unwrap();
        let shell=std::fs::canonicalize("/bin/sh").unwrap();
        let work=std::fs::canonicalize(dir.path()).unwrap();
        for code in ["exit 0","exit 7"]{
            let status=probe(&shell,&work,&["-c",code],Duration::from_secs(5)).unwrap();
            assert_eq!(status.code(),Some(if code=="exit 0"{0}else{7}));
        }
    }
    #[cfg(unix)]
    #[test] fn normal_exit_stops_remaining_group(){
        let dir=tempfile::tempdir().unwrap();
        let shell=std::fs::canonicalize("/bin/sh").unwrap();
        let work=std::fs::canonicalize(dir.path()).unwrap();
        let status=probe(&shell,&work,&["-c","(sleep 1; printf survived > survived) & exit 7"],Duration::from_secs(5)).unwrap();
        assert_eq!(status.code(),Some(7));
        thread::sleep(Duration::from_millis(1200));
        assert!(!work.join("survived").exists());
    }
    #[cfg(unix)]
    #[test] fn probe_reports_timeout(){
        let dir=tempfile::tempdir().unwrap();
        let shell=std::fs::canonicalize("/bin/sh").unwrap();
        let work=std::fs::canonicalize(dir.path()).unwrap();
        assert_eq!(probe(&shell,&work,&["-c","sleep 5"],Duration::from_millis(100)).unwrap_err().kind(),io::ErrorKind::TimedOut);
    }
    #[test] fn rejects_relative_or_missing_program(){
        let dir=tempfile::tempdir().unwrap();
        assert_eq!(probe(Path::new("not-absolute"),dir.path(),&[],Duration::from_secs(1)).unwrap_err().kind(),io::ErrorKind::InvalidInput);
        assert!(probe(&dir.path().join("missing"),dir.path(),&[],Duration::from_secs(1)).is_err());
    }
    #[test] fn rejects_unbounded_duration(){
        let dir=tempfile::tempdir().unwrap();
        assert_eq!(probe(&dir.path().join("missing"),dir.path(),&[],Duration::from_secs(61)).unwrap_err().kind(),io::ErrorKind::InvalidInput);
    }
}
