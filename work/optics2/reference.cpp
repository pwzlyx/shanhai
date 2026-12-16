// CPU reference for the neutral-material study. C++17, no graphics backend.
// Metres, linear radiance, parallel projected rays, opaque two-sided triangles.
// One path sample uses a cosine-weighted hemisphere and explicit sun queries.
// The constant environment integral is tabulated as a control variate.
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <string>
#include <thread>
#include <vector>
#include <stdexcept>
using namespace std;
constexpr double pi=3.141592653589793;
struct V{
 double x=0,y=0,z=0;
 double operator[](int k)const{return k==0?x:k==1?y:z;}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
 V operator*(double s)const{return {x*s,y*s,z*s};}
};
istream& operator>>(istream& in,V& v){return in>>v.x>>v.y>>v.z;}
double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-b.y*a.z,a.z*b.x-a.x*b.z,a.x*b.y-b.x*a.y};}
V unit(V v){return v*(1/sqrt(max(1e-30,dot(v,v))));}
V lo(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V hi(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Ray{
 V o,d,inv;
 Ray(V o,V d):o(o),d(d){
  auto recip=[](double x){return abs(x)>1e-20?1/x:copysign(1e30,x);};
  inv={recip(d.x),recip(d.y),recip(d.z)};
 }
};
struct Hit{double t=100,u=0,v=0;int index=-1;};
struct Face{V p,u,v,a,b,c,mid;};
struct Node{
 V low{1,1,1},high{-1,-1,-1};
 int l=0,r=0,start=0,stop=0;
 bool covers(const Ray& ray,double t)const{
  V a=(low-ray.o)*ray.inv,b=(high-ray.o)*ray.inv;
  V m=lo(a,b),M=hi(a,b);
  return max(max(m.x,m.y),max(m.z,0.))<=min(min(M.x,M.y),min(M.z,t));
 }
};
struct Scene{
 vector<Face> faces;
 vector<Node> nodes;
 int split(int first,int end){
  int i=nodes.size();nodes.emplace_back();
  Node n;
  V low=n.low,high=n.high;
  for(int j=first;j<end;j++){
   auto &f=faces[j];
   n.low=lo(n.low,f.p+lo(V{},lo(f.u,f.v)));
   n.high=hi(n.high,f.p+hi(V{},hi(f.u,f.v)));
   low=lo(low,f.mid);high=hi(high,f.mid);
  }
  if(end-first<=5){n.start=first;n.stop=end;}
  else{
   V size=high-low;
   int dim=size.x>size.y?0:1;if(size.z>size[dim])dim=2;
   int mid=(first+end)/2;
   nth_element(faces.begin()+first,faces.begin()+mid,faces.begin()+end,[dim](const Face& a,const Face& b){return a.mid[dim]<b.mid[dim];});
   n.l=split(first,mid);n.r=split(mid,end);
  }
  nodes[i]=n;return i;
 }
 Scene(string file,int n,int count){
  ifstream in(file,ios::binary);
  vector<float> buf(n*6);
  vector<uint32_t> ids(3*count);
  in.read((char*)buf.data(),buf.size()*4);
  in.read((char*)ids.data(),ids.size()*4);
  if(!in||in.peek()!=EOF)throw runtime_error("bad geometry file");
  auto at=[&](int i){return V{buf.at(i*3),buf.at(i*3+1),buf.at(i*3+2)};};
  for(int i=0;i<count;i++){
   int a=ids[i*3],b=ids[i*3+1],c=ids[i*3+2];
   V p=at(a),q=at(b),r=at(c);
   faces.push_back({p,q-p,r-p,at(a+n),at(b+n),at(c+n),(p+q+r)*(1./3)});
  }
  split(0,count);
 }
 bool query(const Ray& ray,Hit& h,bool any=false)const{
  int stack[64]={0},num=1;
  while(num){
   const auto &n=nodes[stack[--num]];
   if(!n.covers(ray,h.t))continue;
   if(n.l){stack[num++]=n.l;stack[num++]=n.r;continue;}
   for(int j=n.start;j<n.stop;j++){
    const auto& f=faces[j];
    V p=cross(ray.d,f.v);
    double det=dot(f.u,p);
    if(abs(det)<1e-17)continue;
    V a=ray.o-f.p;double u=dot(a,p)/det;
    if(u<0||u>1)continue;
    V q=cross(a,f.u);double v=dot(ray.d,q)/det;
    if(v<0||u+v>1)continue;
    double t=dot(f.v,q)/det;
    if(t<1e-7||t>=h.t)continue;
    h={t,u,v,j};if(any)return true;
   }
  }
  return h.index>=0;
 }
};
struct Rng{
 uint32_t state;
 double next(){state^=state<<13;state^=state>>17;state^=state<<5;return (state+.5)/4294967296.;}
};
struct Surface{
 V p,n,v,tangent,bitangent;
 double nv;
 Surface(const Scene& s,const Ray& ray,const Hit& h){
  const auto& f=s.faces[h.index];
  v=ray.d*(-1);
  V G=unit(cross(f.u,f.v));
  n=unit(f.a*(1-h.u-h.v)+f.b*h.u+f.c*h.v);
  if(dot(G,v)<0){n=n*(-1);G=G*(-1);}
  nv=max(1e-6,dot(n,v));
  p=ray.o+ray.d*h.t+G*.000005;
  tangent=unit(cross(abs(n.y)<.95?V{0,1,0}:V{1,0,0},n));
  bitangent=cross(n,tangent);
 }
 V sample(double u,double a)const{
  const double r=sqrt(u);
  return tangent*(r*cos(a))+bitangent*(r*sin(a))+n*sqrt(1-u);
 }
};
struct Sun{V d,radiance;};
struct Study{
 int size;double span,distance,rough,sky;V base,eye,right,up;vector<Sun> suns;
 double aa;
 vector<V> table;
 // Lambert diffuse + GGX, height-correlated Smith visibility, Schlick F0=.04.
 V brdf(double nv,double nl,double vl)const{
  const double hv=sqrt(max(1e-14,.5*(1+vl))),nh=min(1.,(nl+nv)/(2*hv));
  const double denom=nh*nh*(aa-1)+1;
  const double D=aa/(pi*denom*denom);
  const double Vg=.5/max(1e-10,nl*sqrt(nv*nv*(1-aa)+aa)+nv*sqrt(nl*nl*(1-aa)+aa));
  const double f=1-hv;
  const double spec=D*Vg*(.04+.96*f*f*f*f*f);
  return base*(1/pi)+V{spec,spec,spec};
 }
 Study(){
  int lights;
  if(!(cin>>size>>span>>distance>>rough>>sky>>base>>lights))throw runtime_error("bad arguments");
  for(int i=0;i<lights;i++){
   V v,c;double power;cin>>v>>c>>power;suns.push_back({unit(v),c*power});
  }
  aa=pow(rough,4);
  // Integrate radiance of an unoccluded, uniform sky by deterministic
  // quadrature. Only deviations from this value need stochastic paths.
  for(int j=0;j<=512;j++){
   double nv=max(.0001,j/512.),x=sqrt(1-nv*nv);V sum;
   for(int a=0;a<64;a++)for(int b=0;b<64;b++){
    const double nl=(a+.5)/64,vl=nv*nl+x*sqrt(1-nl*nl)*cos(2*pi*(b+.5)/64);
    sum=sum+brdf(nv,nl,vl)*nl;
   }
   table.push_back(sum*(2*pi*sky/4096));
  }
 }
 V skyTerm(double c)const{
  double d=min(1.,c)*512;int i=min(511,int(d));return table[i]*(i+1-d)+table[i+1]*(d-i);
 }
 V lighting(const Scene& scene,const Surface& surf,V* open=nullptr)const{
  V result;
  for(const auto& l:suns){
   double nl=dot(surf.n,l.d);
   if(nl<=0)continue;
   V flux=brdf(surf.nv,nl,dot(surf.v,l.d))*l.radiance*nl;
   if(open)*open=*open+flux;
   Hit shadow;
   if(!scene.query(Ray(surf.p,l.d),shadow,true))result=result+flux;
  }
  return result;
 }
 // Subtract background exactly once at each occupied ray. Limit to three
 // further surface interactions, then keep the terminal direct lighting.
 V bounce(const Scene& scene,const Surface& s,V dir,Rng& rng,int remaining)const{
  Ray ray(s.p,dir);Hit h;
  if(!scene.query(ray,h))return {};
  Surface next(scene,ray,h);
  V other=lighting(scene,next);
  if(remaining>1){
   const double u=rng.next();
   const double phi=2*pi*rng.next();
   other=other+skyTerm(next.nv)+bounce(scene,next,next.sample(u,phi),rng,remaining-1);
  }
  return (other-V{sky,sky,sky})*brdf(s.nv,max(1e-7,dot(s.n,dir)),dot(s.v,dir))*pi;
 }
 void render(const Scene& scene,const string& name,int seed,int grid,int paths)const{
  const auto start=chrono::steady_clock::now();
  vector<uint8_t> path(size*size*4),open(path),shadow(path);
  auto encode=[](double x){x=clamp(x,0.,1.);return uint8_t(round(255*(x<=.0031308?12.92*x:1.055*pow(x,1/2.4)-.055)));};
  atomic<int> row(0);
  auto worker=[&](){
   for(;;){
    int y=row++;if(y>=size)break;
    for(int x=0;x<size;x++){
     int k=y*size+x;uint32_t key=(k+1)*2654435761u^uint32_t(seed)*2246822519u;
     Rng rng{key|1u};
     V total,clear,visible;int hits=0;
     for(int j=0;j<grid;j++)for(int i=0;i<grid;i++){
      const double u=(x+(i+.5)/grid)/size-.5,v=.5-(y+(j+.5)/grid)/size;
      Ray ray(eye*distance+right*(u*span)+up*(v*span),eye*(-1));Hit h;
      if(!scene.query(ray,h))continue;
      hits++;
      Surface s(scene,ray,h);
      V ambient=skyTerm(s.nv),direct=lighting(scene,s,&clear);
      clear=clear+ambient;
      visible=visible+ambient+direct;
      const double offset=rng.next();
      for(int a=0;a<paths;a++){
       double t=(a+rng.next())/paths,phi=2*pi*(offset+a*.61803398875);
       total=total+bounce(scene,s,s.sample(t,phi),rng,3);
      }
     }
     if(!hits)continue;
     auto write=[&](vector<uint8_t>& image,V v){
      for(int i=0;i<3;i++)image[4*k+i]=encode(v[i]/hits);
      image[4*k+3]=uint8_t(round(255.*hits/(grid*grid)));
     };
     write(open,clear);write(shadow,visible);write(path,visible+total*(1./paths));
    }
   }
  };
  vector<thread> tasks;for(int i=0;i<8;i++)tasks.emplace_back(worker);
  for(auto &t:tasks)t.join();
  auto save=[&](string suffix,const vector<uint8_t>& im){
   ofstream out(name+"-"+suffix+".rgba",ios::binary);out.write((char*)im.data(),im.size());
   if(!out)throw runtime_error("write failed");
  };
  save("path",path);save("open",open);save("shadow",shadow);
  cout<<name<<" "<<chrono::duration<double>(chrono::steady_clock::now()-start).count()<<" seconds"<<endl;
 }
};
int main(){
 Study study;string file,output;int vertices,triangles,seed,grid,paths;
 while(cin>>file>>vertices>>triangles>>output>>seed>>grid>>paths>>study.eye>>study.right>>study.up){
  Scene scene(file,vertices,triangles);
  study.render(scene,output,seed,grid,paths);
 }
}
