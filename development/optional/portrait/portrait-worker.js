// Only estimate face locations and landmarks. All models run locally, on still images.
import {Human} from './vision/human.esm.js';
const root=new URL('./vision/',self.location.href).href;
const off={enabled:false};
const estimator=new Human({
  backend:new URL(self.location.href).searchParams.has('cpu')?'cpu':'wasm',
  modelBasePath:root,wasmPath:root,warmup:'none',async:false,
  cacheModels:false,cacheSensitivity:0,skipAllowed:false,
  filter:{enabled:false,return:false},gesture:off,body:off,hand:off,object:off,segmentation:off,
  face:{enabled:true,detector:{rotation:true,maxDetected:3,minConfidence:.26,skipFrames:0,skipTime:0,return:false},
    mesh:{enabled:true},iris:off,attention:off,emotion:off,description:off,antispoof:off,liveness:off}
});
let queue=Promise.resolve();
let ready=false;
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    let tensor;
    try{
      if(!ready){
        await estimator.load();
        ready=true;
      }
      tensor=estimator.tf.tensor(new Uint8Array(data.buffer),[data.h,data.w,4],'int32');
      const result=await estimator.detect(tensor);
      if(result.error)throw Error(result.error);
      const faces=result.face.filter(f=>f.mesh?.length>=468).map(f=>f.mesh.slice(0,468).map(pt=>pt.slice(0,2)));
      self.postMessage({id:data.id,faces});
    }catch(err){self.postMessage({id:data.id,error:String(err.message).slice(0,150)});}
    finally{tensor?.dispose();}
  });
};
