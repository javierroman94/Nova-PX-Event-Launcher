//! Reproducible in-process microbenchmark, not a desktop benchmark.
use std::time::{Duration,Instant};
pub fn samples(count:usize,mut operation:impl FnMut())->Vec<Duration>{
    let mut values=Vec::with_capacity(count.clamp(1,1000));
    for _ in 0..count.clamp(1,1000){let start=Instant::now();operation();values.push(start.elapsed());}
    values.sort_unstable();values
}
pub fn median(values:&[Duration])->Option<Duration>{values.get(values.len()/2).copied()}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn sample_count(){let v=samples(5,||{});assert_eq!(v.len(),5);assert!(median(&v).is_some());}
}
