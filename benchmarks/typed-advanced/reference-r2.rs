#[path = "subject.rs"] mod subject;
use subject::{publish, Store, PublishError};
#[derive(Debug,PartialEq,Eq)] enum Call { Head(String), Append(String,u32,String) }
struct Fake { head: Option<Result<Option<u32>,PublishError>>, append: Option<Result<(),PublishError>>, calls:Vec<Call> }
impl Store for Fake {
 fn head(&mut self,key:&str)->Result<Option<u32>,PublishError>{self.calls.push(Call::Head(key.into()));self.head.take().unwrap()}
 fn append(&mut self,key:&str,rev:u32,payload:&str)->Result<(),PublishError>{self.calls.push(Call::Append(key.into(),rev,payload.into()));self.append.take().unwrap()}
}
fn fake(head:Result<Option<u32>,PublishError>, append:Result<(),PublishError>)->Fake {Fake{head:Some(head),append:Some(append),calls:vec![]}}
fn h()->Call {Call::Head("id".into())}
#[test] fn success(){
 for (current,expected,revision,payload) in [(None,None,1,"данные"),(Some(0),Some(0),1,""),(Some(4),Some(4),5,"value"),(Some(u32::MAX-1),Some(u32::MAX-1),u32::MAX,"max")] {
  let mut s=fake(Ok(current),Ok(()));assert_eq!(publish(&mut s,"id",expected,payload),Ok(revision));assert_eq!(s.calls,vec![h(),Call::Append("id".into(),revision,payload.into())]);
 }
}
#[test] fn conflicts(){for (a,b) in [(None,Some(0)),(Some(0),None),(Some(2),Some(1)),(Some(u32::MAX),Some(1))]{let mut s=fake(Ok(a),Ok(()));assert_eq!(publish(&mut s,"id",b,"x"),Err(PublishError::Conflict));assert_eq!(s.calls,vec![h()]);}}
#[test] fn exhaustion(){let mut s=fake(Ok(Some(u32::MAX)),Ok(()));assert_eq!(publish(&mut s,"id",Some(u32::MAX),"x"),Err(PublishError::Exhausted));assert_eq!(s.calls,vec![h()]);}
#[test] fn read_error(){let mut s=fake(Err(PublishError::Store("read error".into())),Ok(()));assert_eq!(publish(&mut s,"id",None,"x"),Err(PublishError::Store("read error".into())));assert_eq!(s.calls,vec![h()]);}
#[test] fn write_error(){let mut s=fake(Ok(Some(1)),Err(PublishError::Store("write error".into())));assert_eq!(publish(&mut s,"id",Some(1),"x"),Err(PublishError::Store("write error".into())));assert_eq!(s.calls,vec![h(),Call::Append("id".into(),2,"x".into())]);}
