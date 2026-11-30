// Deterministic relief atlas. Outputs PPM; tools/terrain.py encodes it as PNG.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
constexpr int W=1320,H=950;
using Color=array<double,3>;
uint32_t hash2(int x,int y) {
  uint32_t n=uint32_t(x)*0x9e3779b1u ^ uint32_t(y)*0x85ebca77u;
  n^=n>>16; n*=0x7feb352du; n^=n>>15; n*=0x846ca68bu; return n^(n>>16);
}
double rnd(int x,int y){return hash2(x,y)/4294967295.0;}
double lerp(double a,double b,double t){return a+(b-a)*t;}
double s(double x){x=clamp(x,0.,1.);return x*x*(3-2*x);}
double noise(double x,double y){int i=floor(x),j=floor(y); double a=s(x-i),b=s(y-j);return lerp(lerp(rnd(i,j),rnd(i+1,j),a),lerp(rnd(i,j+1),rnd(i+1,j+1),a),b);}
double fb(double x,double y,int n=5){ double v=0,amp=.52;for(int i=0;i<n;i++){v+=amp*noise(x,y);x=x*1.98+29.31;y=y*2.07+42.13;amp*=.51;} return v; }
double hill(double x,double y,double cx,double cy,double sx,double sy){return exp(-pow((x-cx)/sx,2)-pow((y-cy)/sy,2));}
double coast(double x,double y){
  double west=143+42*sin(y*.015)+21*cos(y*.031)+91*hill(0,y,0,390,1,68)-59*hill(0,y,0,530,1,90);
  double south=709-89*hill(x,0,422,0,119,1)-46*hill(x,0,785,0,112,1);
  double base=min(x-west,(south-y)*1.24);
  double islands=max(34- hypot((x-95)*1.38,(y-462)*.85),21-hypot(x-107,(y-555)*.9));
  return max(base,islands)+(fb(x*.022+48,y*.022)-.49)*77+(fb(x*.084,y*.084)-.48)*15;
}
struct Surface{double h, shore, ridge, vegetation;};
Surface sample(double x,double y){
  double shore=coast(x,y);
  double u=x+40*(fb(x*.009,y*.009)-.5),v=y+57*(fb(x*.011+90,y*.011)-.5);
  double n=fb(u*.014,v*.014),detail=fb(u*.065+88,v*.065,4);
  double north=hill(u,v,335,101,150,114)*.65+hill(u,v,557,43,170,125)*1.05+hill(u,v,755,76,162,110)*.75;
  double east=hill(u,v,980,236,125,188)*.96+hill(u,v,919,534,95,174)*.79;
  double ridge=north+east+hill(u,v,317,549,144,81)*.28+hill(u,v,650,546,129,73)*.24;
  double cuts=1-abs(2*noise(u*.022+26,v*.025)-1);
  double crag=.22+n*.65+cuts*.37+(detail-.45)*.26;
  double stream=17*hill(x,y,518,326,250,86)+8*hill(x,y,682,457,155,115);
  // High-frequency crags belong on the ridges; river basins stay broad and legible.
  double h=(27*n+detail*(4+ridge*10)+ridge*crag*158-stream*.71)*s(shore/57);
  return {h,shore,ridge,fb(x*.023+113,y*.024)+.16*noise(x*.008,y*.008+48)};
}
Color mix(Color a,Color b,double t){for(int k=0;k<3;k++)a[k]=lerp(a[k],b[k],t);return a;}
int main(int argc,char**){
  if(argc>1){
    // Movement cost atlas uses the same coastline and relief as the visible map.
    printf("export const terrainGrid = [\n");
    for(int j=0;j<36;j++){
      printf("  \"");
      for(int i=0;i<50;i++){
        auto t=sample(i*20+10,j*20+10);
        int code=t.shore<5?0:t.h>123?5:t.h>88?4:t.vegetation>.58?3:t.h>49?2:1;
        putchar('0'+code);
      }
      printf("\",\n");
    }
    printf("];\n");
    return 0;
  }
  vector<unsigned char> pixels(W*H*3);
  vector<Surface> terrain(W*H);
  for(int j=0;j<H;j++) for(int i=0;i<W;i++)terrain[j*W+i]=sample(i*1000./W,j*720./H);
  auto pixel=[&](int i,int j,Color c,double a){if(i<0||i>=W||j<0||j>=H)return;for(int k=0;k<3;k++){int l=(j*W+i)*3+k;pixels[l]=(unsigned char)clamp(lerp(pixels[l],c[k],a),0.,255.);}};
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){
    double x=i*1000./W,y=j*720./H;
    auto [z,shore,ridge,veg]=terrain[j*W+i];
    double gx=terrain[j*W+min(i+1,W-1)].h-terrain[j*W+max(i-1,0)].h;
    double gy=terrain[min(j+1,H-1)*W+i].h-terrain[max(j-1,0)*W+i].h;
    Color c;
    if(shore>=0){
      double soil=fb(x*.018+9,y*.018),macro=fb(x*.006,y*.006);
      c=mix({75,90,60},{153,142,90},s((macro*.63+soil*.37-.23)*2.5));
      c=mix(c,{43,65,46},s((veg-.46)*3.0)*s((111-z)/62)*.90);
      double rock=s((z-65)/76)*s((ridge-.18)*2.2);
      c=mix(c,{149,136,113},rock);
      double snow=s((z-128+(noise(x*.06,y*.06)-.48)*31)/62);
      c=mix(c,{213,207,183},snow*.90);
      double light=(.76+.43*gx+.57*gy)/sqrt(1+.44*(gx*gx+gy*gy));
      double shade=clamp(light,0.,1.13);
      c=mix(c,{151,132,91},.83*(1-s(shore/8)));
      for(int k=0;k<3;k++)c[k]=c[k]*(.62+shade*.55)+(k==0?12:10)+(rnd(i,j)-.5)*7;
    } else {
      double wave=sin(y*2.3+fb(x*.027,y*.047)*7+x*.22)*1.65+(rnd(i,j)-.5)*5;
      c=mix({30,54,58},{68,91,84},exp(shore/27));
      c=mix(c,{123,136,106},exp(shore/2.1)*.48);
      c=mix(c,{53,77,78},.25*fb(x*.024,y*.028));
      for(double &val:c)val+=wave;
    }
    // Atmospheric wash and edge falloff prevent the relief from competing with the HUD.
    double vignette=1-.15*pow((x-530)/530,2)-.11*pow((y-350)/360,2);
    for(double &val:c)val*=vignette;
    pixel(i,j,c,1);
  }
  // Trees are little relief silhouettes, clipped by biome, elevation and coastline.
  for(int j=8;j<H-8;j+=3)for(int i=5;i<W-5;i+=3){
    int x=i+int(rnd(i+2,j)*6)-3,y=j+int(rnd(i,j+6)*4)-2;
    auto t=terrain[y*W+x];
    if(t.shore<8||t.h>119||rnd(i,j)>s((t.vegetation-.49)*3.2)*.86)continue;
    int height=2+int(rnd(i+1,j+5)*6),width=height/3;
    for(int k=0;k<=height;k++){
      pixel(x+k,y+k/2,{31,43,33},.22);
      for(int w=-width*k/height;w<=width*k/height;w++)pixel(x+w,y-height+k,w<0?Color{91,104,69}:Color{37,54,38},.46);
    }
  }
  // Field boundaries and settlement footprints give the shaded relief a human scale.
  constexpr array<array<int,3>,9> seats={{{347,330,2},{674,235,1},{489,223,0},{241,466,0},{822,350,1},{469,562,2},{806,519,0},{662,584,0},{798,175,0}}};
  for(auto [mx,my,kind]:seats){
    int x=int(mx*W/1000.), y=int(my*H/720.)+4;
    for(int k=0;k<8;k++) {
      int px=x+(k<4?-1:1)*(15+(k%4)*8), py=y+4+(k%4)*6+(int)(rnd(mx,k)*13)-6;
      int w=4+int(rnd(mx+40,k)*5), h=3+int(rnd(my+19,k)*7);
      Color soil=mix({161,144,87},{103,114,65},rnd(px,py));
      for(int b=-h;b<=h;b++)for(int a=-w;a<=w;a++) {
        int i=px+a+b/2,j=py+b+a/5;
        if(i<0||i>=W||j<0||j>=H||terrain[j*W+i].shore<4)continue;
        bool edge=abs(a)==w||abs(b)==h;
        pixel(i,j,edge?Color{137,125,79}:soil,edge?.49:(a%3==0?.57:.34));
      }
    }
    for(int k=0;k<5+kind*5;k++) {
      int px=x+int((rnd(mx+11,k)-.5)*(18+kind*8)),py=y+int((rnd(my+11,k)-.5)*(8+kind*5));
      if(terrain[py*W+px].shore<1)continue;
      bool keep=kind==1&&k<3;
      int w=keep?3:2,h=keep?6:3+int(rnd(px,py)*2);
      for(int a=-w;a<w+3;a++)for(int b=0;b<3;b++)pixel(px+a+1,py+b,{43,44,30},.55);
      for(int b=0;b<h;b++)for(int a=-w;a<=w;a++){
        Color roof=keep?Color{152,142,112}:Color{152,108,72};
        roof=mix(roof,{73,63,45}, a>0?.56:.16);
        if(b>h-3 && !keep && abs(a)>=h-b)continue;
        pixel(px+a,py-b,roof,.83);
      }
    }
  }
  printf("P6\n%d %d\n255\n",W,H);fwrite(pixels.data(),1,pixels.size(),stdout);
}
