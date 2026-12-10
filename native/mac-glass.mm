// Native macOS Liquid Glass. No private selectors or simulated CSS blur.
#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <node_api.h>
#import <objc/runtime.h>
#include <cstring>
#include <cmath>

static char GlassKey,LoupeKey,PanelsKey,BackdropKey,ArtworkKey,PanelViewsKey;
@interface ChompLoupeHost : NSView
@end
@implementation ChompLoupeHost
- (NSView *)hitTest:(NSPoint)point { return nil; }
@end

static napi_value NapiBool(napi_env env, bool value) {
  napi_value result; napi_get_boolean(env, value, &result); return result;
}
static bool Supported() {
  if (@available(macOS 26.0, *)) return NSClassFromString(@"NSGlassEffectView") != Nil;
  return false;
}
static napi_value IsSupported(napi_env env, napi_callback_info info) {
  return NapiBool(env, Supported());
}
static napi_value Apply(napi_env env, napi_callback_info info) {
  if (!Supported() || ![NSThread isMainThread]) return NapiBool(env, false);
  size_t argc=1; napi_value arg; napi_get_cb_info(env,info,&argc,&arg,nullptr,nullptr);
  bool buffer=false; void *data=nullptr; size_t length=0;
  if (argc!=1 || napi_is_buffer(env,arg,&buffer)!=napi_ok || !buffer ||
      napi_get_buffer_info(env,arg,&data,&length)!=napi_ok || length!=sizeof(void *)) {
    napi_throw_type_error(env,nullptr,"Expected Electron NSView handle"); return nullptr;
  }
  void *pointer=nullptr; std::memcpy(&pointer,data,sizeof(pointer));
  if (!pointer) return NapiBool(env,false);
  @autoreleasepool {
    if (@available(macOS 26.0, *)) {
      NSView *handle=(__bridge NSView *)pointer;
      NSWindow *window=handle.window;
      NSView *container=window.contentView;
      if (!window || !container) return NapiBool(env,false);
      NSView *existing=objc_getAssociatedObject(container,&GlassKey);
      if (NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) {
        [existing removeFromSuperview]; objc_setAssociatedObject(container,&GlassKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        return NapiBool(env,false);
      }
      if (existing && existing.superview==container) return NapiBool(env,true);
      NSRect bounds=container.bounds;const CGFloat height=48;NSRect frame=NSMakeRect(NSMinX(bounds),container.isFlipped?NSMinY(bounds):NSMaxY(bounds)-height,NSWidth(bounds),height);
      NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:frame];
      glass.cornerRadius=0;
      glass.contentView=[[NSView alloc] initWithFrame:glass.bounds];glass.contentView.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
      glass.autoresizingMask=NSViewWidthSizable|(container.isFlipped?NSViewMaxYMargin:NSViewMinYMargin);
      // Insert below Chromium's web contents; pointer events stay in Chromium.
      [container addSubview:glass positioned:NSWindowBelow relativeTo:nil];
      objc_setAssociatedObject(container,&GlassKey,glass,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      window.opaque=NO; window.backgroundColor=NSColor.clearColor;
      return NapiBool(env,true);
    }
  }
  return NapiBool(env,false);
}
// A native glass-backed overlay above the web contents. Exact pixel grid and
// swatches are provided as a raster by the renderer, not refracted glass.
static napi_value SetLoupe(napi_env env,napi_callback_info info){
  if(!Supported()||![NSThread isMainThread])return NapiBool(env,false);
  size_t argc=5;napi_value argv[5];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
  if(argc<1)return NapiBool(env,false);
  void *data=nullptr;size_t len=0;bool isBuffer=false;
  if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return NapiBool(env,false);
  void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return NapiBool(env,false);
  @autoreleasepool{
    if(@available(macOS 26.0,*)){
      NSView *handle=(__bridge NSView *)pointer;NSView *container=handle.window.contentView;if(!container)return NapiBool(env,false);
      ChompLoupeHost *host=objc_getAssociatedObject(container,&LoupeKey);
      if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&LoupeKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return NapiBool(env,false);}
      double x=0,y=0,size=0;void *png=nullptr;size_t pngSize=0;
      if(argc!=5||napi_get_value_double(env,argv[1],&x)!=napi_ok||napi_get_value_double(env,argv[2],&y)!=napi_ok||napi_get_value_double(env,argv[3],&size)!=napi_ok||napi_get_buffer_info(env,argv[4],&png,&pngSize)!=napi_ok||pngSize>512*1024||size!=188||!std::isfinite(x)||!std::isfinite(y))return NapiBool(env,false);
      NSImage *image=[[NSImage alloc] initWithData:[NSData dataWithBytes:png length:pngSize]];if(!image)return NapiBool(env,false);
      NSRect webRect=[handle convertRect:NSMakeRect(x,handle.isFlipped?y:handle.bounds.size.height-y-size,size,size) toView:container];
      if(!host){
        host=[[ChompLoupeHost alloc] initWithFrame:webRect];
        // Circular native lens behind the exact-pixel grid.
        NSGlassEffectView *glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:NSMakeRect(26,52,136,136)];
        glass.cornerRadius=68;
        NSImageView *content=[[NSImageView alloc] initWithFrame:host.bounds];content.imageScaling=NSImageScaleAxesIndependently;content.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
        [host addSubview:glass];[host addSubview:content positioned:NSWindowAbove relativeTo:glass];[container addSubview:host positioned:NSWindowAbove relativeTo:nil];
        objc_setAssociatedObject(container,&LoupeKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      }
      host.frame=webRect;NSImageView *content=(NSImageView *)host.subviews.lastObject;content.image=image;
      return NapiBool(env,true);
    }
  }
  return NapiBool(env,false);
}

// Native material substrate. The web renderer reveals it through cutouts in
// the canvas background. A local artwork mirror sits behind the glass.
static bool ReadNumber(napi_env env,napi_value object,const char *name,double &v){
  napi_value a;return napi_get_named_property(env,object,name,&a)==napi_ok&&napi_get_value_double(env,a,&v)==napi_ok&&std::isfinite(v);
}
static bool ReadRect(napi_env env,napi_value object,NSRect &r){
  double x,y,w,h;if(!ReadNumber(env,object,"x",x)||!ReadNumber(env,object,"y",y)||!ReadNumber(env,object,"width",w)||!ReadNumber(env,object,"height",h)||w<=0||h<=0||w>65536||h>65536||std::abs(x)>65536||std::abs(y)>65536)return false;r=NSMakeRect(x,y,w,h);return true;
}
static NSRect ConvertWebRect(NSView *handle,NSView *container,NSRect r){
  if(!handle.isFlipped)r.origin.y=NSHeight(handle.bounds)-NSMaxY(r);
  return [handle convertRect:r toView:container];
}
static napi_value SetPanels(napi_env env,napi_callback_info info){
  if(!Supported()||![NSThread isMainThread])return NapiBool(env,false);
  size_t argc=4;napi_value argv[4];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
  if(argc<1)return NapiBool(env,false);bool isBuffer=false;void *data=nullptr;size_t len=0;
  if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return NapiBool(env,false);
  void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return NapiBool(env,false);
  @autoreleasepool{if(@available(macOS 26.0,*)){
    NSView *handle=(__bridge NSView *)pointer,*container=handle.window.contentView;if(!container)return NapiBool(env,false);
    ChompLoupeHost *host=objc_getAssociatedObject(container,&PanelsKey);
    if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&PanelsKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return NapiBool(env,false);}
    bool isArray=false;uint32_t count=0;if(argc!=4||napi_is_array(env,argv[1],&isArray)!=napi_ok||!isArray||napi_get_array_length(env,argv[1],&count)!=napi_ok||count>8)return NapiBool(env,false);
    napi_value boardValue,artValue,darkValue;NSRect board,art;bool dark=false;
    if(napi_get_named_property(env,argv[2],"board",&boardValue)!=napi_ok||napi_get_named_property(env,argv[2],"artwork",&artValue)!=napi_ok||!ReadRect(env,boardValue,board)||!ReadRect(env,artValue,art)||napi_get_named_property(env,argv[2],"dark",&darkValue)!=napi_ok||napi_get_value_bool(env,darkValue,&dark)!=napi_ok)return NapiBool(env,false);
    NSMutableArray<NSValue *> *frames=[NSMutableArray array];NSMutableArray<NSNumber *> *radii=[NSMutableArray array],*keys=[NSMutableArray array];
    for(uint32_t i=0;i<count;i++){napi_value item;NSRect r;double radius;if(napi_get_element(env,argv[1],i,&item)!=napi_ok||!ReadRect(env,item,r)||!ReadNumber(env,item,"radius",radius)||radius<0||radius>40)return NapiBool(env,false);napi_value seam;bool squareRight=false,hasSeam=false;if(napi_has_named_property(env,item,"squareRight",&hasSeam)!=napi_ok)return NapiBool(env,false);if(hasSeam&&(napi_get_named_property(env,item,"squareRight",&seam)!=napi_ok||napi_get_value_bool(env,seam,&squareRight)!=napi_ok))return NapiBool(env,false);radius=MIN(radius,MIN(r.size.width/2,r.size.height/2));if(squareRight)r.size.width+=radius; // extend rounded inner corners beneath the opaque detail column; the DOM aperture ends at the straight seam.
      double key=i+1;bool hasKey=false;if(napi_has_named_property(env,item,"id",&hasKey)!=napi_ok||(hasKey&&(!ReadNumber(env,item,"id",key)||key<1||key>8||floor(key)!=key)))return NapiBool(env,false);if([keys containsObject:@(key)])return NapiBool(env,false);[keys addObject:@(key)];[frames addObject:[NSValue valueWithRect:ConvertWebRect(handle,container,r)]];[radii addObject:@(radius)];}
    bool pngBuffer=false;napi_is_buffer(env,argv[3],&pngBuffer);NSImage *image=nil;if(pngBuffer){void *png=nullptr;size_t bytes=0;if(napi_get_buffer_info(env,argv[3],&png,&bytes)!=napi_ok||bytes>8*1024*1024)return NapiBool(env,false);image=[[NSImage alloc] initWithData:[NSData dataWithBytes:png length:bytes]];if(!image)return NapiBool(env,false);}
    if(!host){host=[[ChompLoupeHost alloc] initWithFrame:container.bounds];host.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;NSView *titleGlass=objc_getAssociatedObject(container,&GlassKey);[container addSubview:host positioned:NSWindowAbove relativeTo:titleGlass];objc_setAssociatedObject(container,&PanelsKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
    [CATransaction begin];[CATransaction setDisableActions:YES];
    if(!NSEqualRects(host.frame,container.bounds))host.frame=container.bounds;
    NSString *appearanceName=dark?NSAppearanceNameDarkAqua:NSAppearanceNameAqua;
    if(![host.appearance.name isEqualToString:appearanceName])host.appearance=[NSAppearance appearanceNamed:appearanceName];
    if(!host.wantsLayer)host.wantsLayer=YES;
    CGColorRef hostColor=(dark?[NSColor colorWithWhite:.14 alpha:1]:[NSColor colorWithWhite:.91 alpha:1]).CGColor;
    if(!host.layer.backgroundColor||!CGColorEqualToColor(host.layer.backgroundColor,hostColor))host.layer.backgroundColor=hostColor;
    NSView *backdrop=objc_getAssociatedObject(host,&BackdropKey);NSImageView *artwork=objc_getAssociatedObject(host,&ArtworkKey);
    if(!backdrop){backdrop=[[NSView alloc] initWithFrame:NSZeroRect];backdrop.wantsLayer=YES;backdrop.layer.masksToBounds=YES;artwork=[[NSImageView alloc] initWithFrame:NSZeroRect];artwork.imageScaling=NSImageScaleAxesIndependently;[backdrop addSubview:artwork];[host addSubview:backdrop positioned:NSWindowBelow relativeTo:nil];objc_setAssociatedObject(host,&BackdropKey,backdrop,OBJC_ASSOCIATION_RETAIN_NONATOMIC);objc_setAssociatedObject(host,&ArtworkKey,artwork,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
    NSRect backdropFrame=[host convertRect:ConvertWebRect(handle,container,board) fromView:container];if(!NSEqualRects(backdrop.frame,backdropFrame))backdrop.frame=backdropFrame;
    CGColorRef backdropColor=(dark?[NSColor colorWithWhite:.14 alpha:1]:[NSColor colorWithWhite:.84 alpha:1]).CGColor;if(!backdrop.layer.backgroundColor||!CGColorEqualToColor(backdrop.layer.backgroundColor,backdropColor))backdrop.layer.backgroundColor=backdropColor;
    NSRect artworkFrame=[backdrop convertRect:ConvertWebRect(handle,container,art) fromView:container];if(!NSEqualRects(artwork.frame,artworkFrame))artwork.frame=artworkFrame;if(image)artwork.image=image;
    // Persistent identities keep AppKit materials attached to their own panel,
    // even when another panel appears, overlaps, or temporarily becomes hidden.
    NSMutableDictionary<NSNumber *,NSGlassEffectView *> *glasses=objc_getAssociatedObject(host,&PanelViewsKey);
    if(!glasses){glasses=[NSMutableDictionary dictionary];objc_setAssociatedObject(host,&PanelViewsKey,glasses,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
    for(NSNumber *key in glasses)if(![keys containsObject:key])glasses[key].hidden=YES;
    for(uint32_t i=0;i<count;i++){NSNumber *key=keys[i];NSGlassEffectView *glass=glasses[key];if(!glass){glass=[[NSClassFromString(@"NSGlassEffectView") alloc] initWithFrame:NSZeroRect];glass.contentView=[[NSView alloc] initWithFrame:NSZeroRect];glass.hidden=YES;[host addSubview:glass positioned:NSWindowAbove relativeTo:nil];glasses[key]=glass;}NSRect nextFrame=[host convertRect:frames[i].rectValue fromView:container];if(!NSEqualRects(glass.frame,nextFrame))glass.frame=nextFrame;CGFloat radius=radii[i].doubleValue;if(glass.cornerRadius!=radius)glass.cornerRadius=radius;if(!NSEqualRects(glass.contentView.frame,glass.bounds))glass.contentView.frame=glass.bounds;if(glass.hidden)glass.hidden=NO;}
    [CATransaction commit];
    return NapiBool(env,true);
  }}return NapiBool(env,false);
}

// AppKit owns slider drawing and pointer tracking. DOM inputs remain the
// editor's value/keyboard/accessibility authority and receive target actions.
static char SlidersKey;
@interface ChompNativeSlider : NSSlider
@property(nonatomic,copy) NSString *chompID;
@property(nonatomic,assign) BOOL chompTracking;
@property(nonatomic,copy) void (^chompEvent)(ChompNativeSlider *,const char *);
@end
@implementation ChompNativeSlider
- (BOOL)acceptsFirstResponder{return NO;}
- (void)mouseDown:(NSEvent *)event {
  if(!self.enabled)return;
  self.chompTracking=YES;
  if(self.chompEvent)self.chompEvent(self,"begin");
  [super mouseDown:event];
  self.chompTracking=NO;
  if(self.chompEvent)self.chompEvent(self,"end");
}
@end
@interface ChompSliderHost : NSView
@property(nonatomic,assign) napi_env env;
@property(nonatomic,assign) napi_ref callbackRef;
@property(nonatomic,strong) NSMutableDictionary<NSString *,ChompNativeSlider *> *sliders;
- (void)emit:(ChompNativeSlider *)sender phase:(const char *)phase;
@end
@implementation ChompSliderHost
- (NSView *)hitTest:(NSPoint)point {NSView *hit=[super hitTest:point];return hit==self?nil:hit;}
- (void)sliderAction:(ChompNativeSlider *)sender{[self emit:sender phase:"input"];}
- (void)emit:(ChompNativeSlider *)sender phase:(const char *)phase{
 if(!self.callbackRef)return;
 napi_handle_scope scope;if(napi_open_handle_scope(self.env,&scope)!=napi_ok)return;
 napi_value cb,receiver,args[3],result;
 if(napi_get_reference_value(self.env,self.callbackRef,&cb)==napi_ok&&napi_get_global(self.env,&receiver)==napi_ok){
  napi_create_string_utf8(self.env,sender.chompID.UTF8String,NAPI_AUTO_LENGTH,&args[0]);
  napi_create_double(self.env,sender.doubleValue,&args[1]);napi_create_string_utf8(self.env,phase,NAPI_AUTO_LENGTH,&args[2]);
  napi_call_function(self.env,receiver,cb,3,args,&result);
 }
 napi_close_handle_scope(self.env,scope);
}
- (void)dealloc{if(_callbackRef)napi_delete_reference(_env,_callbackRef);}
@end
static napi_value SetSliders(napi_env env,napi_callback_info info){
 if(!Supported()||![NSThread isMainThread])return NapiBool(env,false);
 size_t argc=4;napi_value argv[4];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
 if(argc<1)return NapiBool(env,false);void *data=nullptr;size_t len=0;bool isBuffer=false;
 if(napi_is_buffer(env,argv[0],&isBuffer)!=napi_ok||!isBuffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return NapiBool(env,false);
 void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return NapiBool(env,false);
 @autoreleasepool{if(@available(macOS 26.0,*)){
  NSView *handle=(__bridge NSView *)pointer,*container=handle.window.contentView;if(!container)return NapiBool(env,false);
  ChompSliderHost *host=objc_getAssociatedObject(container,&SlidersKey);
  if(argc==1||NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency){[host removeFromSuperview];objc_setAssociatedObject(container,&SlidersKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return NapiBool(env,false);}
  bool isArray=false,dark=false;uint32_t count=0;napi_valuetype callbackType;
  if(argc!=4||napi_is_array(env,argv[1],&isArray)!=napi_ok||!isArray||napi_get_array_length(env,argv[1],&count)!=napi_ok||count>96||napi_get_value_bool(env,argv[2],&dark)!=napi_ok||napi_typeof(env,argv[3],&callbackType)!=napi_ok||callbackType!=napi_function)return NapiBool(env,false);
  NSMutableArray<NSDictionary *> *items=[NSMutableArray array];
  for(uint32_t i=0;i<count;i++){
   napi_value item,idValue,disabledValue;NSRect r;double low,high,value;bool disabled=false;char id[80];size_t written=0;
   if(napi_get_element(env,argv[1],i,&item)!=napi_ok||!ReadRect(env,item,r)||!ReadNumber(env,item,"min",low)||!ReadNumber(env,item,"max",high)||!ReadNumber(env,item,"value",value)||high<=low||value<low||value>high||napi_get_named_property(env,item,"id",&idValue)!=napi_ok||napi_get_value_string_utf8(env,idValue,id,sizeof(id),&written)!=napi_ok||written==0||written>=sizeof(id)-1||napi_get_named_property(env,item,"disabled",&disabledValue)!=napi_ok||napi_get_value_bool(env,disabledValue,&disabled)!=napi_ok)return NapiBool(env,false);
   NSString *key=[NSString stringWithUTF8String:id];if(!key)return NapiBool(env,false);
   [items addObject:@{@"id":key,@"frame":[NSValue valueWithRect:ConvertWebRect(handle,container,r)],@"min":@(low),@"max":@(high),@"value":@(value),@"disabled":@(disabled)}];
  }
  if(!host){
   host=[[ChompSliderHost alloc]initWithFrame:container.bounds];host.env=env;host.sliders=[NSMutableDictionary dictionary];napi_ref callbackRef=nullptr;
   if(napi_create_reference(env,argv[3],1,&callbackRef)!=napi_ok)return NapiBool(env,false);host.callbackRef=callbackRef;
   host.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;[container addSubview:host positioned:NSWindowAbove relativeTo:nil];objc_setAssociatedObject(container,&SlidersKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  }
  [CATransaction begin];[CATransaction setDisableActions:YES];if(!NSEqualRects(host.frame,container.bounds))host.frame=container.bounds;NSString *appearanceName=dark?NSAppearanceNameDarkAqua:NSAppearanceNameAqua;if(![host.appearance.name isEqualToString:appearanceName])host.appearance=[NSAppearance appearanceNamed:appearanceName];
  NSMutableSet<NSString *> *wanted=[NSMutableSet set];NSColor *tint=dark?[NSColor colorWithSRGBRed:53.0/255 green:210.0/255 blue:182.0/255 alpha:1]:[NSColor colorWithSRGBRed:0 green:123.0/255 blue:104.0/255 alpha:1];
  for(NSDictionary *item in items){
   NSString *key=item[@"id"];[wanted addObject:key];ChompNativeSlider *slider=host.sliders[key];
   if(!slider){slider=[[ChompNativeSlider alloc]initWithFrame:NSZeroRect];slider.chompID=key;slider.continuous=YES;slider.controlSize=NSControlSizeRegular;slider.target=host;slider.action=@selector(sliderAction:);[slider setAccessibilityElement:NO];__weak ChompSliderHost *weakHost=host;slider.chompEvent=^(ChompNativeSlider *sender,const char *phase){[weakHost emit:sender phase:phase];};host.sliders[key]=slider;[host addSubview:slider];}
   if(slider.chompTracking)continue;
   NSRect nextFrame=[host convertRect:[item[@"frame"] rectValue] fromView:container];if(!NSEqualRects(slider.frame,nextFrame))slider.frame=nextFrame;double low=[item[@"min"] doubleValue],high=[item[@"max"] doubleValue],value=[item[@"value"] doubleValue];if(slider.minValue!=low)slider.minValue=low;if(slider.maxValue!=high)slider.maxValue=high;if(slider.doubleValue!=value)slider.doubleValue=value;BOOL enabled=![item[@"disabled"] boolValue];if(slider.enabled!=enabled)slider.enabled=enabled;if(![slider.trackFillColor isEqual:tint])slider.trackFillColor=tint;
  }
  for(NSString *key in host.sliders.allKeys)if(![wanted containsObject:key]&&!host.sliders[key].chompTracking){[host.sliders[key] removeFromSuperview];[host.sliders removeObjectForKey:key];}
  [CATransaction commit];return NapiBool(env,true);
 }}return NapiBool(env,false);
}

#include "mac-controls.inc"
NAPI_MODULE_INIT() {
  napi_property_descriptor properties[]={
    {"isSupported",nullptr,IsSupported,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"apply",nullptr,Apply,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setLoupe",nullptr,SetLoupe,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setPanels",nullptr,SetPanels,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setSliders",nullptr,SetSliders,nullptr,nullptr,nullptr,napi_default,nullptr},
    {"setControls",nullptr,SetControls,nullptr,nullptr,nullptr,napi_default,nullptr}
  };
  napi_define_properties(env,exports,6,properties);
  return exports;
}
