// crop = [left, top, width, height], measured on the union of the native minimap
// and relief alpha masks. All nine full sheets retain their original 10 px/m scale.
const layouts={
  1:{
    width:2720,height:2380,gutterX:1440,key:{x:1510,y:2072,maxWidth:1186},
    panels:[
      {id:'layer01-1',x:24,y:24,w:1416,h:2332,crop:[30,25,1311,2215]},
      {id:'layer01-2',x:1464,y:24,w:1232,h:510,crop:[65,82,324,282]},
      {id:'layer01-3',x:1464,y:558,w:1232,h:620,crop:[44,341,1108,406]},
      {id:'layer01-4',x:1464,y:1202,w:670,h:806,crop:[213,48,380,589]},
      // Laboratory arrival for Energy's cross-floor lift, shown at the same scale.
      {id:'layer02-1',inset:true,x:2158,y:1202,w:538,h:806,crop:[515,2826,480,534]}
    ]
  },
  2:{
    width:4464,height:3504,gutterX:2128,key:{x:3000,y:240,maxWidth:1400},
    panels:[
      {id:'layer02-1',x:24,y:24,w:2028,h:3456,crop:[139,78,1894,3190]},
      // Offset Map 2 towards the bottom to line up the five paired lift landings.
      {id:'layer02-2',x:2208,y:1212,w:2232,h:2268,crop:[84,92,2068,2120]},
      {id:'layer02-3',x:2208,y:24,w:680,h:1136,crop:[34,62,373,963]}
    ]
  },
  3:{
    width:1752,height:1520,gutterX:786,key:{x:58,y:800,maxWidth:650},
    panels:[
      {id:'layer03-1',x:24,y:24,w:720,h:584,crop:[82,70,258,294]},
      {id:'layer03-2',x:830,y:24,w:898,h:1472,crop:[37,36,742,1272]}
    ]
  }
};
export function getStitchLayout(floor) {
  return Object.hasOwn(layouts,floor)?layouts[floor]:null;
}
