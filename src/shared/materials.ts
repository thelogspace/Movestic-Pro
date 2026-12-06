/**
 * Materyal kütüphanesi (GLSL, kendi formüllerimiz; doku dosyası yok, hepsi hesapla üretilir).
 * Hem 2B Materyal / Işık modülleri hem 3B Render kullanır.
 *  - envSky(r): yansıma yönüne göre yordamsal stüdyo ortamı (gökyüzü, zemin, softbox şeritleri, güneş).
 *  - thinFilm(c, d): ince film girişimi (sabun köpüğü / yanardöner renk).
 *  - MAT(n, v, l, m, tint, lc): seçilen materyal için ışıklı renk. n, v, l birim vektör.
 *  - PBR(n, v, l, base, metal, rough, lc, env): GGX dağılımı + Schlick fresnel + Smith gölgeleme (bilinen fizik formülleri).
 */
export const MAT_COUNT = 10;

export const MATERIALS_GLSL = `
vec3 envSky(vec3 r){float y=r.y;
 vec3 c=mix(vec3(.06,.055,.08),vec3(.82,.86,.95),smoothstep(-.15,.85,y));
 c=mix(vec3(.16,.13,.12),c,smoothstep(-.32,-.04,y));
 c+=smoothstep(.93,.995,.5+.5*sin(atan(r.z,r.x)*3.+1.2))*smoothstep(-.1,.4,y)*.9;
 c+=pow(max(dot(r,normalize(vec3(.45,.75,.48))),0.),90.)*5.;return c;}
vec3 thinFilm(float c,float d){vec3 w=vec3(1.,1.18,1.42);return .5+.5*cos(6.2831*(d*c*w*2.4+vec3(0.,.15,.3)));}
vec3 MAT(vec3 n,vec3 v,vec3 l,float m,vec3 tint,vec3 lc){
 vec3 r=reflect(-v,n);float nv=max(dot(n,v),0.),nl=max(dot(n,l),0.);vec3 h=normalize(l+v);float nh=max(dot(n,h),0.);
 float fr=pow(1.-nv,5.);vec3 env=envSky(r);float sp=pow(nh,80.);
 if(m<.5)return env*mix(vec3(.92),vec3(1.),fr)*mix(vec3(1.),tint,.25)+sp*lc;
 if(m<1.5){vec3 f0=vec3(1.,.77,.34);return env*mix(f0,vec3(1.),fr)*1.05+sp*lc*vec3(1.,.9,.6);}
 if(m<2.5){vec3 f0=vec3(.96,.58,.44);return env*mix(f0,vec3(1.),fr)+sp*lc*vec3(1.,.8,.7);}
 if(m<3.5)return tint*(.18+.82*nl)*lc+env*(.04+.5*fr)+sp*lc*1.3;
 if(m<4.5)return tint*(.12+.88*nl)*lc+pow(nh,40.)*lc*.7+env*fr*.25;
 if(m<5.5){float wrap=(dot(n,l)+.55)/1.55;float back=pow(max(dot(v,-l),0.),3.)*(1.-nv);
  return tint*(max(wrap,0.)*.85+.15)*lc+tint*back*.6+env*fr*.35+pow(nh,60.)*lc*.5;}
 if(m<6.5)return thinFilm(nv,1.4)*env*1.1+thinFilm(nv,2.2)*fr*.6+sp*lc;
 if(m<7.5){float q=nl>.6?1.:nl>.25?.6:.28;vec3 c=tint*(.2+q*.85)*lc+step(.6,pow(nh,30.))*lc*.8;return nv<.25?c*.15:c;}
 if(m<8.5){float rim=pow(1.-nv,2.2);return tint*(.25+.55*nl)*lc+mix(tint,vec3(1.),.4)*rim*.9;}
 return tint*(.22+.78*pow(nl,.8))*lc;}
vec3 PBR(vec3 n,vec3 v,vec3 l,vec3 base,float metal,float rough,vec3 lc,float envK){
 float a=max(rough*rough,.002);vec3 h=normalize(l+v);float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
 vec3 f0=mix(vec3(.04),base,metal);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 float a2=a*a,dd=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*dd*dd);float k=(rough+1.)*(rough+1.)/8.;
 float G=nl/(nl*(1.-k)+k)*nv/(nv*(1.-k)+k);vec3 spec=D*G*F/(4.*nl*nv+1e-4);
 vec3 kd=(1.-F)*(1.-metal);vec3 direct=(kd*base/3.14159+spec)*lc*nl*3.;
 vec3 r=reflect(-v,n);vec3 sharp=envSky(r),blurry=mix(vec3(.3,.3,.34),vec3(.62,.64,.7),.5+.5*r.y);
 vec3 fe=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);vec3 amb=mix(sharp,blurry,smoothstep(.0,.8,rough))*fe*envK+kd*base*blurry*.35;
 return direct+amb;}
`;
