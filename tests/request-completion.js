// A fixture counter before route.fulfill is not a browser completion barrier.
export async function captureRequestCompletion(page,predicate){
 const request=await page.waitForRequest(predicate);
 const settled=new Promise(resolve=>{
  const finish=item=>{if(item===request)done(false);};
  const fail=item=>{if(item===request)done(true);};
  const done=failed=>{page.off('requestfinished',finish);page.off('requestfailed',fail);resolve(failed);};
  page.on('requestfinished',finish);page.on('requestfailed',fail);
 });
 return {request,settled};
}
export async function finishCapturedRequest(page,captured){
 const {request,settled}=await captured,failed=await settled;
 if(failed){if(!request.failure())throw new Error('Expected the captured browser request to have failed');}
 else {const response=await request.response();if(!response)throw new Error('Expected a completed response for the captured request');await response.finished();}
 // These race tests installed a virtual clock. Process the completed request's
 // microtasks and a browser frame before checking UI and subsequent mutations.
 await page.clock.runFor(20);
}
