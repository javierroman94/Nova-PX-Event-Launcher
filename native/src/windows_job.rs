//! Windows-only bounded probe. Create suspended, assign to job, then resume.
use std::{ffi::{OsStr,OsString},io,mem::{size_of,zeroed},os::windows::{ffi::OsStrExt,process::ExitStatusExt},path::Path,process::ExitStatus,ptr::{null,null_mut},time::Duration};
use windows_sys::Win32::{
    Foundation::{CloseHandle,HANDLE,WAIT_OBJECT_0,WAIT_TIMEOUT},
    System::{
        JobObjects::{CreateJobObjectW,SetInformationJobObject,AssignProcessToJobObject,TerminateJobObject,JobObjectExtendedLimitInformation,JOBOBJECT_EXTENDED_LIMIT_INFORMATION,JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE},
        Threading::{CreateProcessW,ResumeThread,TerminateProcess,WaitForSingleObject,GetExitCodeProcess,STARTUPINFOW,PROCESS_INFORMATION,CREATE_SUSPENDED,CREATE_NO_WINDOW,CREATE_UNICODE_ENVIRONMENT},
    },
};

struct Handle(HANDLE);
impl Drop for Handle{
    fn drop(&mut self){unsafe{CloseHandle(self.0);}}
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
fn environment(working:&Path)->io::Result<Vec<u16>>{
    // Allow only OS/runtime essentials, not CI tokens or arbitrary JVM flags.
    let allowed=["SYSTEMROOT","WINDIR","SYSTEMDRIVE","TEMP","TMP","USERPROFILE","LOCALAPPDATA","APPDATA","PROGRAMDATA","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMW6432","PATH","PATHEXT","COMSPEC"];
    let mut vars:Vec<(OsString,OsString)>=std::env::vars_os().filter(|(k,_)|allowed.contains(&k.to_string_lossy().to_ascii_uppercase().as_str())).collect();
    vars.push(("HORIZON_HOME".into(),working.as_os_str().to_owned()));
    vars.sort_by_key(|(k,_)|k.to_string_lossy().to_ascii_uppercase());
    let mut out=Vec::new();
    for (k,v) in vars{out.extend(wide(&k)?);out.push(61);out.extend(wide(&v)?);out.push(0);}
    out.push(0);
    Ok(out)
}
pub(super) fn probe(executable:&Path,working:&Path,args:&[&str],timeout:Duration)->io::Result<ExitStatus>{
    if !executable.extension().is_some_and(|e|e.eq_ignore_ascii_case("exe")){return Err(io::ErrorKind::InvalidInput.into());}
    let app=terminated(executable.as_os_str())?;
    let cwd=terminated(working.as_os_str())?;
    let mut cmd=Vec::new();
    quote(executable.as_os_str(),&mut cmd)?;
    for arg in args{cmd.push(32);quote(OsStr::new(arg),&mut cmd)?;}
    cmd.push(0);
    if cmd.len()>32767{return Err(io::ErrorKind::InvalidInput.into());}
    let env=environment(working)?;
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
        let mut startup:STARTUPINFOW=zeroed();
        startup.cb=size_of::<STARTUPINFOW>() as u32;
        let mut info:PROCESS_INFORMATION=zeroed();
        if CreateProcessW(app.as_ptr(),cmd.as_mut_ptr(),null(),null(),0,CREATE_SUSPENDED|CREATE_NO_WINDOW|CREATE_UNICODE_ENVIRONMENT,env.as_ptr().cast(),cwd.as_ptr(),&startup,&mut info)==0{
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
        if ResumeThread(thread.0)==u32::MAX{return Err(io::Error::last_os_error());}
        match WaitForSingleObject(process.0,timeout.as_millis().max(1) as u32){
            WAIT_OBJECT_0=>{
                let mut code=0;
                if GetExitCodeProcess(process.0,&mut code)==0{return Err(io::Error::last_os_error());}
                // Closing the job also terminates any remaining associated children.
                Ok(ExitStatus::from_raw(code))
            },
            WAIT_TIMEOUT=>{
                if TerminateJobObject(job.0,1)==0{return Err(io::Error::last_os_error());}
                if WaitForSingleObject(process.0,5000)!=WAIT_OBJECT_0{return Err(io::Error::other("Job termination not confirmed"));}
                Err(io::ErrorKind::TimedOut.into())
            },
            _=>Err(io::Error::last_os_error()),
        }
    }
}
#[cfg(test)]
mod tests{
    use super::*;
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
    #[test] fn job_times_out_running_process(){
        let dir=tempfile::tempdir().unwrap();
        let root=std::env::var_os("SystemRoot").unwrap();
        let ping=Path::new(&root).join("System32/ping.exe");
        assert_eq!(probe(&ping,dir.path(),&["-n","10","127.0.0.1"],Duration::from_millis(100)).unwrap_err().kind(),io::ErrorKind::TimedOut);
    }
}
