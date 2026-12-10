//! Internal bounded process probe. Not exposed to renderer or imported profiles.
use std::{io, path::Path, process::{Command,Stdio,ExitStatus}, time::{Duration,Instant}, thread};

/// Run a fixed, caller-approved command in a private working directory.
/// Discard output, avoid shell interpretation, remove injection variables.
/// Only the direct child is supervised; not a sandbox or a process-tree kill.
pub(crate) fn probe(executable:&Path,working:&Path,args:&[&str],timeout:Duration)->io::Result<ExitStatus>{
    if !executable.is_absolute()||!working.is_absolute()||timeout.is_zero()||timeout>Duration::from_secs(60){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    if !std::fs::symlink_metadata(executable)?.is_file()||!std::fs::symlink_metadata(working)?.is_dir(){
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut command=Command::new(executable);
    command.args(args).current_dir(working).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    for key in ["JAVA_TOOL_OPTIONS","_JAVA_OPTIONS","JDK_JAVA_OPTIONS","CLASSPATH","LD_PRELOAD","LD_LIBRARY_PATH","DYLD_INSERT_LIBRARIES","DYLD_LIBRARY_PATH","RUST_LOG","HORIZON_HOME"]{
        command.env_remove(key);
    }
    command.env("HORIZON_HOME",working);
    let mut child=command.spawn()?;
    let started=Instant::now();
    loop {
        match child.try_wait(){
            Ok(Some(status))=>return Ok(status),
            Ok(None) if started.elapsed()<timeout=>thread::sleep(Duration::from_millis(25)),
            Ok(None)=>{
                let _=child.kill();
                child.wait()?;
                return Err(io::ErrorKind::TimedOut.into());
            },
            Err(e)=>{
                let _=child.kill();
                let _=child.wait();
                return Err(e);
            }
        }
    }
}
#[cfg(test)]
mod tests{
    use super::*;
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
