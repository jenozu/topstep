/* B06 wiring: the manual Sync port implemented by the B06-B controller. Synthetic mock chart only. */
'use strict';
const {cats}=require('../mock-sync');
function createSyntheticLifecycle({controller}){
  if(!controller)throw Error('MISSING_MOCK_PORT');
  return Object.freeze({
    inspect:()=>controller.inspect(),
    // The owner gesture is the manual Sync that reached this call. recheck runs before each mutation.
    apply:({plan,categories=cats,event,recheck})=>controller.apply(plan,categories,{ownerInitiated:true,event,requireInspect:true,recheck}),
    // Category hide and explicit recovery are distinct owner gestures. Both reuse the
    // controller's authenticated permit and ownership checks; this wrapper only routes
    // the already-validated operation to the existing synthetic product primitive.
    hide:({plan,categories,event,recheck})=>controller.apply(plan,categories,{ownerInitiated:true,event,requireInspect:true,recheck}),
    restore:({plan,categories=cats,event,recheck})=>controller.restore(plan,categories,{ownerInitiated:true,event,requireInspect:true,recheck}),
    clear:async({assert})=>{const r=await controller.clear({ownerInitiated:true,assert});return r.status==='CLEARED'?{status:'CLEARED',ownershipVerified:true}:r;},
    invalidate:event=>controller.invalidate(event),
    disconnect:()=>{controller.unbind();return controller.invalidate();},
    abort:()=>controller.markStale(),
    current:()=>controller.view().current
  });
}
module.exports={createSyntheticLifecycle};
