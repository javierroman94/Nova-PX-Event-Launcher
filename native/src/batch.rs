//! Bounded parallel jobs; retry only transient transport failures.
use std::{io, thread, time::Duration};

pub fn retry<T>(mut operation: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    for attempt in 0..3 {
        match operation() {
            Err(e) if attempt < 2 && matches!(e.kind(), io::ErrorKind::TimedOut | io::ErrorKind::ConnectionReset | io::ErrorKind::ConnectionAborted | io::ErrorKind::Interrupted | io::ErrorKind::UnexpectedEof) => {
                thread::sleep(Duration::from_millis(200 * (1 << attempt)));
            }
            other => return other,
        }
    }
    unreachable!()
}

pub fn parallel<T: Sync, R: Send>(jobs: &[T], workers: usize, execute: impl Fn(&T) -> R + Sync) -> Vec<R> {
    // At most eight active jobs, in input order; no unbounded thread creation.
    let mut results = Vec::with_capacity(jobs.len());
    for chunk in jobs.chunks(workers.clamp(1, 8)) {
        thread::scope(|scope| {
            let handles: Vec<_> = chunk.iter().map(|job| {
                let execute = &execute;
                scope.spawn(move || execute(job))
            }).collect();
            results.extend(handles.into_iter().map(|h| h.join().expect("worker panicked")));
        });
    }
    results
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn ordered_jobs() { assert_eq!(parallel(&[1,2,3,4,5], 2, |n| n * 2), vec![2,4,6,8,10]); }
    #[test] fn retries_transient_errors() {
        let mut calls=0;
        let value=retry(|| { calls+=1; if calls==1 { Err(io::ErrorKind::TimedOut.into()) } else { Ok(42) } }).unwrap();
        assert_eq!((value,calls),(42,2));
    }
    #[test] fn never_retries_bad_digest() {
        let mut calls=0;
        let _: io::Result<()> = retry(|| { calls+=1; Err(io::ErrorKind::InvalidData.into()) });
        assert_eq!(calls,1);
    }
}
