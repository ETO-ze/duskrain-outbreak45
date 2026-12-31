// Surveyed ground positions use world X, Z, sole height. The last value
// of each landing marks a jump. A path may include multiple take-offs.
// Yaw faces the covered approach when no opponent is visible.
export const defenseLines={
  map34:[
    {name:'长廊礼盒',yaw:-2.15,path:[[-13.25,16.75,1.448],[-13,14.5,3.074,1]]},
    {name:'西侧叠箱',yaw:-1.5,path:[[-18.75,23.25,1.448],[-21,23.5,3.475,1]]},
    {name:'雪人高箱',yaw:1.6,path:[[15.25,18.75,1.448],[15.5,21.5,3.475,1]]},
    {name:'雪人矮箱',yaw:1.4,path:[[12.25,23.75,1.448],[15,24,2.712,1]]},
    {name:'北侧礼盒',yaw:-2.8,path:[[-12.25,-7.75,1.448],[-12.19,-10.155,2.972,1]]},
    {name:'大厅展台',yaw:1.05,path:[[.75,-2.25,2.006],[2.5,-.5,3.352,1]]},
    {name:'圣诞树台',yaw:-1.9,path:[[-18.25,5.75,1.448],[-20,4,2.62,1]]}
  ],
  wind:[
    {name:'南区东窗',yaw:.62,path:[[11.25,10.25,9.07],[11.5,13,10.72,1]]},
    {name:'南区西窗',yaw:-.7,path:[[-10.25,9.25,9.07],[-10,12,10.72,1]]},
    {name:'北侧高台',yaw:-2.8,path:[[-.75,-32.75,9.07],[-2.5,-34.5,10.85,1]]},
    {name:'西北掩体',yaw:1.05,path:[[-25.25,-29.25,12.38],[-25,-31.5,13.41,1]]}
  ]
};
