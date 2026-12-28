// 게임에 쓰인 GLB를 works/ 페이지용으로 줄인다: 삼각형 축소, WebP 텍스처, meshopt 압축.
//   npm install @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node tools/works-models.mjs <rune-bastion-defence 폴더> <출력 폴더>
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,resample,simplify,textureCompress,weld,meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';import {statSync,mkdirSync} from 'node:fs';
const [,,src,out]=process.argv;mkdirSync(out,{recursive:true});await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
// 이름: [원본, 목표 삼각형, 텍스처 크기, 남길 동작]
const M={hero:['assets/characters/hero',14000,1024,['idle','run','attack','cheer']],'hero-s':['assets/characters/hero',9000,512,['cheer']],footman:['assets/characters/footman',7000,512,['idle','run','cheer']],goblin:['assets/characters/goblin',6000,512,['run','attack','death']],
wolf:['assets/characters/wolf',6000,512,['run']],sword:['assets/models/w_sword',1800,512],shield:['assets/models/w_fshield',1500,512],castle:['mobile/models/castle',13000,1024],'castle-s':['mobile/models/castle',8000,512],mage:['mobile/models/mage_3',9000,1024],archer:['mobile/models/archer_3',7000,1024],
tree:['mobile/models/tree_round_v',3200,512],pine:['mobile/models/tree_pine_v',3200,512],crystals:['mobile/models/crystals',1200,512],lamp:['mobile/models/lamp',900,256],rocks:['assets/models/rocks_v',900,256],flowers:['assets/models/flowers',900,256]};
// 끝에 이름을 적으면 그것만 만든다. -s는 휴대폰용
const only=process.argv.slice(4);let sum=0;for(const [n,[f,tri,tex,clips]] of Object.entries(M).filter(([n])=>!only.length||only.includes(n))){const d=await io.read(`${src}/${f}.glb`),r=d.getRoot();
 for(const a of r.listAnimations())if(!clips?.includes(a.getName())){a.listChannels().forEach(c=>c.dispose());a.listSamplers().forEach(c=>c.dispose());a.dispose();}
 const count=()=>r.listMeshes().flatMap(m=>m.listPrimitives()).reduce((s,p)=>s+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0);const t0=count();
 // 접선은 버린다. three.js가 화면에서 계산하고, 접선 때문에 갈라진 꼭짓점이 합쳐져 파일이 크게 준다
 for(const m of r.listMeshes())for(const p of m.listPrimitives())p.setAttribute('TANGENT',null);
 // 금속과 거칠기 그림은 절반 크기로 줄인다
 await d.transform(dedup(),weld(),...(t0>tri?[simplify({simplifier:MeshoptSimplifier,ratio:tri/t0,error:.02})]:[]),resample({tolerance:1e-3}),textureCompress({encoder:sharp,targetFormat:'webp',resize:[tex,tex],quality:74,slots:/baseColor|normal|emissive/}),textureCompress({encoder:sharp,targetFormat:'webp',resize:[tex/2,tex/2],quality:70,slots:/metallic|occlusion/}),prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));
 await io.write(`${out}/${n}.glb`,d);const s=statSync(`${out}/${n}.glb`).size;sum+=s;console.log(n,t0,'→',count(),(s/1024|0)+'KB');}
console.log('total',(sum/1024|0)+'KB');
