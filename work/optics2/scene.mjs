// All 3D coordinates, including camera vectors, are in the same Y-up frame.
// Both renderers use one orthographic projection convention.
export const study={
 size:640,span:.428,distance:1,roughness:.71,base:0xb2b8b3,sky:.13,
 lights:[{name:'key',direction:[3,4,3],color:0xfff1d7,power:2.15},
  {name:'edge',direction:[-3,2,-3],color:0xc0e0ff,power:1.51}],
 cameras:[
  {id:'oblique',yaw:22.5,pitch:8,role:'test'},
  {id:'side',yaw:-67.5,pitch:-6,role:'test'},
  {id:'high',yaw:-22.5,pitch:27,role:'test'},
  {id:'front',yaw:0,pitch:0,role:'train'}
 ]
}
