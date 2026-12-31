// Simplified offline coastlines.
export const land = [
"-17,15 -16,22 -10,29 -6,36 10,37 12,33 20,30 23,33 32,31 36,23 43,12 51,12 49,6 42,-2 40,-11 35,-18 36,-23 31,-30 26,-34 18,-35 12,-18 14,-12 9,0 10,4 5,6 -5,5 -10,4 -16,12",
"44,-25 43,-17 50,-12 49,-20 46,-26",
"-9,36 -9,44 -2,44 -5,49 3,51 9,55 10,58 13,54 21,55 25,60 30,60 21,64 24,66 18,65 18,60 12,56 5,59 5,63 15,69 26,71 40,68 41,64 55,69 68,72 72,66 80,73 104,78 115,73 130,72 144,73 160,69 179,69 179,64 166,59 157,51 160,61 142,57 141,47 130,42 127,35 124,39 119,39 122,31 116,23 108,21 109,12 105,9 100,15 104,1 99,6 94,17 89,22 81,16 77,7 72,19 67,24 58,25 53,27 48,30 51,25 56,24 60,22 56,17 44,12 39,21 35,28 36,36 29,36 26,40 35,42 41,41 39,46 31,46 28,41 23,40 24,36 20,39 14,45 18,41 16,38 12,42 8,44 4,43 0,39 -2,37",
"-6,50 -3,54 -6,58 -3,59 2,52","-10,52 -9,55 -6,55 -6,52","-24,64 -20,67 -13,66 -15,63",
"-168,66 -156,71 -140,70 -125,72 -112,68 -96,74 -80,72 -85,64 -95,60 -83,53 -77,58 -78,63 -61,56 -54,48 -67,47 -75,39 -81,32 -80,25 -84,29 -95,29 -98,22 -91,18 -87,22 -88,16 -78,9 -83,8 -104,19 -113,30 -122,38 -125,50 -131,55 -151,60 -165,55 -158,62",
"-73,77 -57,82 -22,83 -12,73 -43,60 -52,63 -55,72",
"-81,8 -72,12 -61,10 -50,1 -35,-6 -40,-18 -48,-25 -55,-35 -65,-45 -68,-55 -74,-51 -71,-30 -76,-14 -81,-5",
"113,-22 124,-14 130,-15 135,-12 140,-17 143,-11 153,-27 150,-37 140,-38 133,-32 115,-35",
"95,6 106,-6 115,-8 105,-7","109,0 118,7 119,-4 112,-4","130,-3 141,-2 151,-10 138,-8","130,31 141,44 145,44 140,36","166,-46 177,-37 174,-42"
].map(s=>s.split(" ").map(pair=>pair.split(",").map(Number)));


// Natural Earth coastline polygons, decoded from delta-encoded TopoJSON arcs.
function coastlines(data){
  const {scale,translate}=data.transform;
  const arcs=data.arcs.map(arc=>{
    let x=0,y=0;
    return arc.map(([dx,dy])=>[(x+=dx)*scale[0]+translate[0],(y+=dy)*scale[1]+translate[1]]);
  });
  const result=[];
  for(const geometry of data.objects.land.geometries??[data.objects.land]){
    const polygons=geometry.type==="Polygon"?[geometry.arcs]:geometry.arcs;
    for(const polygon of polygons)for(const ring of polygon){
      result.push(ring.flatMap(i=>i<0?arcs[~i].slice().reverse():arcs[i]));
    }
  }
  return result;
}

let detailed;
function loadCoasts(){
  detailed??=fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json")
    .then(r=>r.json()).then(coastlines).catch(()=>null);
  return detailed;
}
function mask(coasts,width){
  const c=document.createElement("canvas");
  c.width=width;c.height=width/2;
  const g=c.getContext("2d");
  g.fillStyle="#fff";g.beginPath();
  for(const ring of coasts){
    // Unwrap paths crossing the date line before drawing both edge copies.
    let previous=ring[0][0],min=previous,max=previous;
    const points=ring.map(([lon,lat])=>{
      while(lon-previous>180)lon-=360;
      while(lon-previous< -180)lon+=360;
      previous=lon;
      min=Math.min(min,lon);max=Math.max(max,lon);
      return [lon,lat];
    });
    if(Math.abs(previous-points[0][0])>180){
      points.push([previous,-90],[points[0][0],-90]);
    }
    for(let shift=min< -180?360:0;shift>=(max>180?-360:0);shift-=360){
      for(let i=0;i<points.length;i++){
        const x=(180+shift+points[i][0])*width/360,y=(90-points[i][1])*width/360;
        if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
      }
      g.closePath();
    }
  }
  g.fill("evenodd");
  if(coasts===land)g.fillRect(0,width*.46,width,width*.04);
  return c;
}

function softwareGlobe(canvas,redraw){
  canvas.width=canvas.height=600;
  const ctx=canvas.getContext("2d"),size=canvas.width;
  const image=ctx.createImageData(size,size),pixels=image.data;
  const sample=rings=>mask(rings,2048).getContext("2d").getImageData(0,0,2048,1024).data;
  let coast=sample(land);
  loadCoasts().then(rings=>{if(rings){coast=sample(rings);redraw()}});
  return m=>{
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=(2*i/size-1)/.96,y=(1-2*j/size)/.96;
      const z=Math.sqrt(1-x*x-y*y);
      if(!Number.isFinite(z))continue;
      const a=m[0]*x+m[1]*y+m[2]*z,b=m[3]*x+m[4]*y+m[5]*z,c=m[6]*x+m[7]*y+m[8]*z;
      const u=Math.floor(1024+Math.atan2(a,c)*1024/Math.PI)&2047;
      const v=Math.min(1023,Math.floor(512-Math.asin(Math.max(-1,Math.min(1,b)))*1024/Math.PI));
      const l=coast[(v*2048+u)*4+3]/255,k=(j*size+i)*4;
      const light=.81+.28*(-.5*x+.62*y+.6*z);
      pixels[k]=(110+l*65)*light;pixels[k+1]=(183+l*19)*light;pixels[k+2]=(217-l*61)*light;pixels[k+3]=255;
    }
    ctx.putImageData(image,0,0);
  };
}

export function createGlobe(canvas,redraw){
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,depth:false});
  if(!gl)return softwareGlobe(canvas,redraw);
  const program=gl.createProgram();
  function shader(type,source){
    const s=gl.createShader(type);
    gl.shaderSource(s,"#version 300 es\nprecision highp float;\n"+source);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,`
    out vec2 screen;
    void main(){
      screen=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(screen,0.,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    in vec2 screen;
    uniform mat3 rotation;
    uniform sampler2D coast;
    uniform sampler2D relief;
    uniform float hasRelief;
    out vec4 colour;
    void main(){
      vec2 xy=screen/.96;
      float r2=dot(xy,xy);
      if(r2>1.) discard;
      vec3 n=vec3(xy,sqrt(max(0.,1.-r2)));
      vec3 p=transpose(rotation)*n;
      vec2 uv=vec2(atan(p.x,p.z)/6.283185307+.5,.5-asin(clamp(p.y,-1.,1.))/3.141592654);
      float lod=clamp(log2(max(1.,length(fwidth(uv)*vec2(8192.,4096.)))),0.,4.);
      float land=textureLod(coast,uv,lod).a;
      float nearShore=textureLod(coast,uv,3.5).a;
      float inland=textureLod(coast,uv,5.5).a;
      float elevation=textureLod(relief,uv,0.).r*hasRelief;
      float latitude=abs(p.y);
      float ice=smoothstep(.88,.97,latitude+elevation*.05);
      float dry=smoothstep(.06,.27,latitude)*(1.-smoothstep(.42,.64,latitude));
      vec3 green=mix(vec3(.48,.71,.56),vec3(.69,.80,.62),.45+.32*sin(16.*p.x+7.*p.z));
      vec3 sand=vec3(.91,.81,.61);
      vec3 ground=mix(green,sand,dry*(.68+.21*cos(p.x*13.+p.y*4.)));
      ground=mix(ground,vec3(.95,.94,.87),smoothstep(.34,.8,elevation));
      ground=mix(ground,vec3(.96,.98,1.),ice);
      vec3 ocean=mix(vec3(.36,.65,.82),vec3(.52,.79,.87),.38+.25*p.y+.28*sin(p.z*6.+p.x*3.));
      ocean=mix(ocean,vec3(.60,.87,.86),min(1.,.85*nearShore+.6*inland));
      vec3 base=mix(ocean,ground,land);
      // Keep the sea and coastline on one continuous surface. Only inland
      // topography perturbs the shading, with a gentle ramp up from sea level.
      float h=(.001*inland+.016*elevation)*smoothstep(.42,.96,nearShore);
      vec3 surface=n*(1.+h);
      vec3 bent=normalize(cross(dFdx(surface),dFdy(surface)));
      vec3 normal=normalize(mix(n,bent,.59*land*smoothstep(.08,.38,n.z)));
      vec3 light=normalize(vec3(-.6,.78,.70));
      float diffuse=dot(normal,light);
      vec3 halfVector=normalize(light+vec3(0,0,1));
      float shine=pow(max(0.,dot(n,halfVector)),18.);
      base=base*(.84+.28*diffuse)+shine*(.085-.055*land);
      float rim=pow(1.-n.z,3.);
      colour=vec4(mix(base,vec3(.84,.95,1.),rim*.51)*.965,1.)*(1.-smoothstep(.9978,1.,r2));
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  function texture(name,unit){
    const tex=gl.createTexture();
    gl.uniform1i(gl.getUniformLocation(program,name),unit);
    return source=>{
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
  }
  const coastline=texture("coast",0),height=texture("relief",1);
  coastline(mask(land,2048));
  height(new ImageData(1,1));
  const size=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),matchMedia("(max-width: 850px)").matches?4096:8192);
  loadCoasts().then(rings=>{
    if(!rings||gl.isContextLost())return;
    coastline(mask(rings,size));redraw();
  });
  const image=new Image();
  image.crossOrigin="anonymous";
  image.onload=()=>{
    if(gl.isContextLost())return;
    height(image);
    gl.uniform1f(gl.getUniformLocation(program,"hasRelief"),1);
    redraw();
  };
  image.src="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png";
  const u=gl.getUniformLocation(program,"rotation");
  return rotation=>{
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(u,false,rotation);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
