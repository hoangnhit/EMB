importScripts('pyodide.js');
let initialized;
async function boot(){
  const base=new URL('./',self.location.href).href;
  const py=await loadPyodide({indexURL:base});
  const [archive,script]=await Promise.all([fetch(base+'emb.zip'),fetch(base+'design.py')]);
  if(!archive.ok || !script.ok) throw Error();
  py.FS.writeFile('/emb.zip',new Uint8Array(await archive.arrayBuffer()));
  py.runPython("import sys; sys.path.insert(0,'/emb.zip')");
  py.runPython(await script.text());
  return py;
}
self.onmessage=async({data})=>{
  try{
    const py=await(initialized??=boot());
    py.globals.set('fmt',data.ext);
    if(data.kind==='open'){
      py.globals.set('raw',new Uint8Array(data.bytes));
      const model=JSON.parse(py.runPython('inspect_design(raw.to_py().tobytes(),fmt)'));
      self.postMessage({model});
    }else{
      py.globals.set('palette',JSON.stringify(data.colors));
      py.globals.set('cuts',JSON.stringify(data.cuts||[]));
      const proxy=py.runPython('encode_design(fmt,palette,cuts)');
      const bytes=proxy.toJs().slice();proxy.destroy();
      self.postMessage({bytes},[bytes.buffer]);
    }
  }catch(error){self.postMessage({error:true});}
};
