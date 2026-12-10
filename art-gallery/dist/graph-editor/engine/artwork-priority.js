// Cooperative gate: an already submitted model dispatch may finish, but the
// next inference stage waits. Cancellation wakes a waiter to run its check.
export class ArtworkPriority {
 constructor(){this.paused=false;this.waiters=[];}
 setPaused(value){this.paused=!!value;if(!this.paused)this.wake();}
 wake(){for(const resolve of this.waiters.splice(0))resolve();}
 async wait(check=()=>{}){while(this.paused){check();await new Promise(resolve=>this.waiters.push(resolve));}check();}
}
