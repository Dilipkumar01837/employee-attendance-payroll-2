import * as T from 'three'

export function mountScene(host: HTMLDivElement): () => void {
  let renderer: T.WebGLRenderer
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }) }
  catch { return () => {} }
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(57, 1, .1, 450)
  const sky = new T.Color('#d3e8d9')
  scene.background = sky
  scene.fog = new T.FogExp2(sky, .009)
  const ambient = new T.HemisphereLight('#fff2cf', '#416b64', 2.1)
  const light = new T.DirectionalLight('#ffd79e', 2.7)
  scene.add(ambient, light)
  const rand = (i: number) => { const v = Math.sin(i*127.1+5)*43758.5453; return v-Math.floor(v) }
  const material = (color: string) => new T.MeshStandardMaterial({color,flatShading:true,roughness:.9})
  const lake = new T.Mesh(new T.PlaneGeometry(160, 340, 32, 65), new T.MeshBasicMaterial({color:'#64aaa7'}))
  lake.rotation.x=-Math.PI/2; lake.position.set(0,0,-70); scene.add(lake)
  for (const side of [-1,1]) {
    const bank = new T.Mesh(new T.PlaneGeometry(66,340),material('#527d65'))
    bank.rotation.x=-Math.PI/2;bank.position.set(side*44,.02,-70);scene.add(bank)
  }
  const ridge = new T.ConeGeometry(1,1,5,1)
  for (let side=-1; side<=1; side+=2) {
    for(let i=0;i<25;i++){
      const z=30-i*12
      const peak=new T.Mesh(ridge,material(['#39776e','#568d85','#81a9a1','#2e605b'][i%4]))
      const h=18+rand(i+side*70)*30, radius=13+rand(i+101)*18
      peak.scale.set(radius,h,radius*.85);peak.position.set(side*(22+radius*.38+rand(i+14)*12),h*.41-2,z)
      peak.rotation.y=rand(i+340)*Math.PI;scene.add(peak)
    }
  }
  const trunk = new T.InstancedMesh(new T.CylinderGeometry(.095,.16,1,5),material('#735b43'),280)
  const crowns = new T.InstancedMesh(new T.ConeGeometry(.75,1.6,5),material('#185c50'),840)
  const dummy = new T.Object3D()
  for(let i=0;i<280;i++){
    const side=i%2?1:-1,z=30-rand(i+801)*290, x=side*(11+rand(i+33)*18),s=.7+rand(i+521)*1.8
    dummy.position.set(x,.55*s,z);dummy.scale.setScalar(s);dummy.rotation.y=rand(i+31)*6.28;dummy.updateMatrix();trunk.setMatrixAt(i,dummy.matrix)
    for(let j=0;j<3;j++){dummy.position.y=(1.25+j*.62)*s;dummy.scale.set(s*(1-j*.2),s,s*(1-j*.2));dummy.updateMatrix();crowns.setMatrixAt(i*3+j,dummy.matrix)}
  }
  scene.add(trunk,crowns)
  const ripple = new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#d7f6e5',transparent:true,opacity:.28,side:T.DoubleSide,depthWrite:false}),150)
  scene.add(ripple)
  const sun = new T.Mesh(new T.SphereGeometry(8,24,16),new T.MeshBasicMaterial({color:'#fff0bd',fog:false}))
  scene.add(sun)
  const wingGeo=new T.BufferGeometry()
  wingGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1.5,0,.1,.6,0,-.55],3))
  const birdMat=new T.MeshBasicMaterial({color:'#244e4b',side:T.DoubleSide,fog:false})
  const birds=Array.from({length:5},()=>{ const g=new T.Group(),a=new T.Mesh(wingGeo,birdMat),b=new T.Mesh(wingGeo,birdMat);b.scale.x=-1;g.add(a,b);scene.add(g);return {g,a,b} })
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
  const pointer=new T.Vector2(), eased=new T.Vector2()
  const day=['#d4e7d9','#a4d8df','#eec09b'].map(c=>new T.Color(c))
  const sunColors=['#fff0bd','#fff9d9','#ffcd83'].map(c=>new T.Color(c))
  const waterColors=['#79b8bd','#4b9da9','#9b8b9b'].map(c=>new T.Color(c))
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75))
  host.appendChild(renderer.domElement)
  let frame=0, dead=false
  function draw(ms:number){
    const reduce=motion.matches, t=reduce?0:ms*.001
    const extent=Math.max(1,document.documentElement.scrollHeight-innerHeight)
    const p=reduce?0:T.MathUtils.clamp(scrollY/extent,0,1)
    const k=p*2, index=Math.min(1,Math.floor(k)), blend=k-index
    eased.lerp(reduce?new T.Vector2():pointer,.055)
    sky.copy(day[index]).lerp(day[index+1],blend);(scene.fog as T.FogExp2).color.copy(sky)
    light.color.copy(sunColors[index]).lerp(sunColors[index+1],blend);light.intensity=2.2+Math.sin(p*Math.PI)*1.3
    ;(lake.material as T.MeshBasicMaterial).color.copy(waterColors[index]).lerp(waterColors[index+1],blend)
    const z=32-p*140
    camera.position.set(eased.x*1.5,8+eased.y*.6,z)
    camera.lookAt(eased.x*.7,6,z-60)
    const horizontal=host.clientWidth<600?10:26
    sun.position.set(horizontal,48+Math.sin(p*Math.PI)*7,z-115)
    light.position.copy(sun.position)
    ;(sun.material as T.MeshBasicMaterial).color.copy(light.color)
    for(let i=0;i<150;i++){dummy.position.set((rand(i+40)-.5)*18,.035,-245+rand(i+940)*280);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set((1+rand(i+110)*4)*(1+.22*Math.sin(t*1.8+i)),.06+.09*rand(i),1);dummy.updateMatrix();ripple.setMatrixAt(i,dummy.matrix)}
    ripple.instanceMatrix.needsUpdate=true
    birds.forEach(({g,a,b},i)=>{g.position.set(-15+i*4+Math.sin(t*.35+i)*4,20+i%3*3,z-70-i*4);a.rotation.z=Math.sin(t*4+i)*.55;b.rotation.z=-a.rotation.z;g.scale.setScalar(.65)})
    renderer.render(scene,camera)
  }
  function loop(ms:number){if(dead)return;draw(ms);frame=requestAnimationFrame(loop)}
  function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/Math.max(host.clientHeight,1);camera.updateProjectionMatrix();if(motion.matches)draw(0)}
  function updateMotion(){cancelAnimationFrame(frame);if(motion.matches)draw(0);else frame=requestAnimationFrame(loop)}
  function onPointer(e:PointerEvent){pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)}
  function contextLost(e:Event){e.preventDefault();cancelAnimationFrame(frame);renderer.domElement.style.display='none'}
  window.addEventListener('resize',resize);window.addEventListener('pointermove',onPointer,{passive:true});motion.addEventListener('change',updateMotion)
  renderer.domElement.addEventListener('webglcontextlost',contextLost)
  resize();updateMotion()
  return ()=>{dead=true;cancelAnimationFrame(frame);window.removeEventListener('resize',resize);window.removeEventListener('pointermove',onPointer);motion.removeEventListener('change',updateMotion);renderer.domElement.removeEventListener('webglcontextlost',contextLost);const geos=new Set<T.BufferGeometry>(), mats=new Set<T.Material>();scene.traverse(o=>{if(o instanceof T.Mesh){geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);if(o instanceof T.InstancedMesh)o.dispose()}});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()}
}
