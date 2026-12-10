// Included by mac-glass.mm. Native control host, using only public AppKit APIs.
static char ControlsKey,ControlIDKey,ControlPresentationKey;
@interface ChompControlHost : NSView <NSTextFieldDelegate,NSTextViewDelegate>
@property(nonatomic,assign) napi_env env;
@property(nonatomic,assign) napi_ref callbackRef;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSView *> *controls;
@property(nonatomic,weak) NSView *editing;
- (void)emit:(NSView *)sender value:(NSString *)value phase:(const char *)phase;
@end
@implementation ChompControlHost
- (NSView *)hitTest:(NSPoint)point {NSView *v=[super hitTest:point];return v==self?nil:v;}
- (void)emit:(NSView *)sender value:(NSString *)value phase:(const char *)phase {
 NSString *key=objc_getAssociatedObject(sender,&ControlIDKey);if(!key||!self.callbackRef)return;
 napi_handle_scope scope;if(napi_open_handle_scope(self.env,&scope)!=napi_ok)return;
 napi_value cb,receiver,args[3],result;
 if(napi_get_reference_value(self.env,self.callbackRef,&cb)==napi_ok&&napi_get_global(self.env,&receiver)==napi_ok){
  napi_create_string_utf8(self.env,key.UTF8String,NAPI_AUTO_LENGTH,&args[0]);
  napi_create_string_utf8(self.env,(value?:@"").UTF8String,NAPI_AUTO_LENGTH,&args[1]);
  napi_create_string_utf8(self.env,phase,NAPI_AUTO_LENGTH,&args[2]);napi_call_function(self.env,receiver,cb,3,args,&result);
 }
 napi_close_handle_scope(self.env,scope);
}
- (void)action:(NSControl *)sender {
 objc_setAssociatedObject(sender,&ControlPresentationKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
 NSString *value=@"";
 if([sender isKindOfClass:NSPopUpButton.class])value=[NSString stringWithFormat:@"%ld",(long)[(NSPopUpButton *)sender indexOfSelectedItem]];
 else if([sender isKindOfClass:NSSegmentedControl.class])value=[NSString stringWithFormat:@"%ld",(long)[(NSSegmentedControl *)sender selectedSegment]];
 else if([sender isKindOfClass:NSSwitch.class])value=[(NSSwitch *)sender state]==NSControlStateValueOn?@"1":@"0";
 else if([sender isKindOfClass:NSColorWell.class]){NSColor *c=[[(NSColorWell *)sender color] colorUsingColorSpace:NSColorSpace.sRGBColorSpace];if(!c)return;value=[NSString stringWithFormat:@"#%02x%02x%02x",(int)round(c.redComponent*255),(int)round(c.greenComponent*255),(int)round(c.blueComponent*255)];}
 [self emit:sender value:value phase:"action"];
}
- (void)controlTextDidBeginEditing:(NSNotification *)n {self.editing=n.object;[self emit:n.object value:[n.object stringValue] phase:"begin"];}
- (void)controlTextDidChange:(NSNotification *)n {[self emit:n.object value:[n.object stringValue] phase:"input"];}
- (void)controlTextDidEndEditing:(NSNotification *)n {objc_setAssociatedObject(n.object,&ControlPresentationKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);self.editing=nil;[self emit:n.object value:[n.object stringValue] phase:"end"];}
- (void)textDidBeginEditing:(NSNotification *)n {NSTextView *t=n.object;self.editing=t.enclosingScrollView;[self emit:t.enclosingScrollView value:t.string phase:"begin"];}
- (void)textDidChange:(NSNotification *)n {NSTextView *t=n.object;[self emit:t.enclosingScrollView value:t.string phase:"input"];}
- (void)textDidEndEditing:(NSNotification *)n {NSTextView *t=n.object;objc_setAssociatedObject(t.enclosingScrollView,&ControlPresentationKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);self.editing=nil;[self emit:t.enclosingScrollView value:t.string phase:"end"];}
- (void)dealloc{if(_callbackRef)napi_delete_reference(_env,_callbackRef);}
@end
@interface ChompActionButton:NSButton
@property(nonatomic,weak) ChompControlHost *chompHost;
@property(nonatomic,strong) NSTrackingArea *chompHoverArea;
@property(nonatomic,assign) BOOL chompFlatTool,chompSelected,chompDark,chompHovered;
- (void)refreshToolHighlight;
@end
@implementation ChompActionButton
- (BOOL)acceptsFirstResponder{return NO;}
- (void)updateTrackingAreas {
 [super updateTrackingAreas];
 if(self.chompHoverArea)[self removeTrackingArea:self.chompHoverArea];
 self.chompHoverArea=[[NSTrackingArea alloc]initWithRect:NSZeroRect options:NSTrackingMouseEnteredAndExited|NSTrackingActiveInKeyWindow|NSTrackingInVisibleRect owner:self userInfo:nil];
 [self addTrackingArea:self.chompHoverArea];
}
- (void)refreshToolHighlight {
 if(!self.chompFlatTool)return;
 NSColor *color=self.chompSelected?[NSColor colorWithWhite:self.chompDark?.96:.20 alpha:1]:
  self.chompHovered&&self.enabled?[NSColor colorWithWhite:self.chompDark?1:0 alpha:self.chompDark?.15:.10]:NSColor.clearColor;
 self.layer.backgroundColor=color.CGColor;
}
- (void)mouseEntered:(NSEvent *)event{self.chompHovered=YES;[self refreshToolHighlight];}
- (void)mouseExited:(NSEvent *)event{self.chompHovered=NO;[self refreshToolHighlight];}
- (void)viewDidMoveToWindow{[super viewDidMoveToWindow];self.chompHovered=NO;[self refreshToolHighlight];}
- (void)rightMouseDown:(NSEvent *)event{[self.chompHost emit:self value:@"" phase:"context"];}
@end
// NSPopUpButton inherits NSButton; it must never enter the generic button
// renderer. AppKit's own item creation installs the popup cell selection action.
@interface ChompPopUpButton : NSPopUpButton
@property(nonatomic,copy) NSArray<NSDictionary *> *chompOptions;
@property(nonatomic,assign) BOOL chompTracking;
@end
@implementation ChompPopUpButton
- (void)mouseDown:(NSEvent *)event {
 if(!self.enabled)return;
 self.chompTracking=YES;
 @try{[super mouseDown:event];}@finally{self.chompTracking=NO;}
}
@end
static BOOL ConfigurePopup(ChompPopUpButton *p,NSArray<NSDictionary *> *options,NSInteger selected){
 if(!options.count||selected< -1||selected>=(NSInteger)options.count)return NO;
 if(![p.chompOptions isEqualToArray:options]){
  [p removeAllItems];p.autoenablesItems=NO;p.menu.autoenablesItems=NO;
  // Use unique temporary names to retain duplicate visible labels and the
  // native popup cell's installed item actions; never insert bare menu items.
  for(NSUInteger i=0;i<options.count;i++)[p addItemWithTitle:[NSString stringWithFormat:@"Chomp option %lu",(unsigned long)i]];
  if(p.numberOfItems!=(NSInteger)options.count)return NO;
  for(NSUInteger i=0;i<options.count;i++){NSMenuItem *item=[p itemAtIndex:(NSInteger)i];item.title=options[i][@"label"];item.enabled=![options[i][@"disabled"] boolValue];}
  p.chompOptions=[options copy];
 }
 if(selected>=0){if(p.indexOfSelectedItem!=selected)[p selectItemAtIndex:selected];}
 else [p selectItem:nil];
 [p synchronizeTitleAndSelectedItem];
 // Only acknowledge a rendered popup if AppKit actually has all items and
 // the selected title/index matches the editor's source of truth.
 for(NSUInteger i=0;i<options.count;i++){NSMenuItem *item=[p itemAtIndex:(NSInteger)i];if(![item.title isEqualToString:options[i][@"label"]]||item.enabled==[options[i][@"disabled"] boolValue])return NO;}
 return p.numberOfItems==(NSInteger)options.count&&p.indexOfSelectedItem==selected&&
  (selected<0||[p.selectedItem.title isEqualToString:options[(NSUInteger)selected][@"label"]]);
}
static napi_value ControlIDs(napi_env env,NSArray<NSString *> *ids){
 napi_value arr;napi_create_array_with_length(env,ids.count,&arr);for(NSUInteger i=0;i<ids.count;i++){napi_value v;napi_create_string_utf8(env,ids[i].UTF8String,NAPI_AUTO_LENGTH,&v);napi_set_element(env,arr,(uint32_t)i,v);}return arr;
}
static NSColor *ControlColor(NSString *hex){
 unsigned int n=0; if(hex.length!=7||![hex hasPrefix:@"#"]||![[NSScanner scannerWithString:[hex substringFromIndex:1]] scanHexInt:&n])return nil;
 return [NSColor colorWithSRGBRed:((n>>16)&255)/255.0 green:((n>>8)&255)/255.0 blue:(n&255)/255.0 alpha:1];
}
static napi_value SetControls(napi_env env,napi_callback_info info){
 if(!Supported()||![NSThread isMainThread])return ControlIDs(env,@[]);
 size_t argc=3;napi_value argv[3];napi_get_cb_info(env,info,&argc,argv,nullptr,nullptr);
 void *data=nullptr;size_t len=0;bool buffer=false;
 if(argc<1||napi_is_buffer(env,argv[0],&buffer)!=napi_ok||!buffer||napi_get_buffer_info(env,argv[0],&data,&len)!=napi_ok||len!=sizeof(void *))return ControlIDs(env,@[]);
 void *pointer=nullptr;std::memcpy(&pointer,data,sizeof(pointer));if(!pointer)return ControlIDs(env,@[]);
 @autoreleasepool{if(@available(macOS 26.0,*)){
  NSView *handle=(__bridge NSView *)pointer,*container=handle.window.contentView;if(!container)return ControlIDs(env,@[]);
  ChompControlHost *host=objc_getAssociatedObject(container,&ControlsKey);
  if(argc==1){if(host.editing)[host.window makeFirstResponder:handle];[host removeFromSuperview];objc_setAssociatedObject(container,&ControlsKey,nil,OBJC_ASSOCIATION_RETAIN_NONATOMIC);return ControlIDs(env,@[]);}
  size_t bytes=0;napi_valuetype type;if(argc!=3||napi_get_value_string_utf8(env,argv[1],nullptr,0,&bytes)!=napi_ok||bytes>4000000||napi_typeof(env,argv[2],&type)!=napi_ok||type!=napi_function)return ControlIDs(env,@[]);
  NSMutableData *raw=[NSMutableData dataWithLength:bytes+1];napi_get_value_string_utf8(env,argv[1],(char *)raw.mutableBytes,bytes+1,&bytes);raw.length=bytes;
  NSDictionary *payload=[NSJSONSerialization JSONObjectWithData:raw options:0 error:nullptr];if(![payload isKindOfClass:NSDictionary.class])return ControlIDs(env,@[]);
  NSArray *items=payload[@"controls"];if(![items isKindOfClass:NSArray.class]||items.count>200)return ControlIDs(env,@[]);
  if(!host){host=[[ChompControlHost alloc]initWithFrame:container.bounds];host.env=env;host.controls=[NSMutableDictionary dictionary];napi_ref ref=nullptr;if(napi_create_reference(env,argv[2],1,&ref)!=napi_ok)return ControlIDs(env,@[]);host.callbackRef=ref;host.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;[container addSubview:host positioned:NSWindowAbove relativeTo:nil];objc_setAssociatedObject(container,&ControlsKey,host,OBJC_ASSOCIATION_RETAIN_NONATOMIC);}
  [CATransaction begin];[CATransaction setDisableActions:YES];
  if(!NSEqualRects(host.frame,container.bounds))host.frame=container.bounds;BOOL dark=[payload[@"dark"] boolValue];NSString *appearanceName=dark?NSAppearanceNameDarkAqua:NSAppearanceNameAqua;if(![host.appearance.name isEqualToString:appearanceName])host.appearance=[NSAppearance appearanceNamed:appearanceName];NSColor *teal=ControlColor(dark?@"#35d2b6":@"#007b68");NSMutableArray<NSString *> *accepted=[NSMutableArray array];
  for(NSDictionary *d in items){
   NSString *key=d[@"id"],*kind=d[@"kind"],*label=d[@"label"],*value=d[@"value"];NSView *view=host.controls[key];
   if(!view){
    if([kind isEqual:@"button"]||[kind isEqual:@"tool"]||[kind isEqual:@"toolbar"]||[kind isEqual:@"check"]||[kind isEqual:@"radio"]||[kind isEqual:@"disclosure"]){ChompActionButton *b=[[ChompActionButton alloc]initWithFrame:NSZeroRect];b.chompHost=host;view=b;}
    else if([kind isEqual:@"switch"])view=[[NSSwitch alloc]initWithFrame:NSZeroRect];
    else if([kind isEqual:@"select"])view=[[ChompPopUpButton alloc]initWithFrame:NSZeroRect pullsDown:NO];
    else if([kind isEqual:@"segments"])view=[[NSSegmentedControl alloc]initWithFrame:NSZeroRect];
    else if([kind isEqual:@"search"])view=[[NSSearchField alloc]initWithFrame:NSZeroRect];
    else if([kind isEqual:@"text"]||[kind isEqual:@"number"])view=[[NSTextField alloc]initWithFrame:NSZeroRect];
    else if([kind isEqual:@"multiline"]){NSScrollView *scroll=[[NSScrollView alloc]initWithFrame:NSZeroRect];scroll.hasVerticalScroller=YES;scroll.borderType=NSBezelBorder;NSTextView *t=[[NSTextView alloc]initWithFrame:NSZeroRect];t.richText=NO;t.verticallyResizable=YES;t.horizontallyResizable=NO;t.autoresizingMask=NSViewWidthSizable;t.textContainer.widthTracksTextView=YES;t.textContainerInset=NSMakeSize(6,6);t.font=[NSFont systemFontOfSize:NSFont.systemFontSize];t.delegate=host;[t setAccessibilityElement:NO];scroll.documentView=t;view=scroll;}
    else if([kind isEqual:@"color"])view=[[NSColorWell alloc]initWithFrame:NSZeroRect];
    else if([kind isEqual:@"progress"])view=[[NSProgressIndicator alloc]initWithFrame:NSZeroRect];
    if(!view)continue;
    objc_setAssociatedObject(view,&ControlIDKey,key,OBJC_ASSOCIATION_COPY_NONATOMIC);
    [view setAccessibilityElement:NO];host.controls[key]=view;[host addSubview:view];
    if([view isKindOfClass:NSControl.class]){NSControl *c=(NSControl *)view;c.target=host;c.action=@selector(action:);c.controlSize=NSControlSizeRegular;}
    if([view isKindOfClass:NSTextField.class]){NSTextField *f=(NSTextField *)view;f.delegate=host;f.bezeled=YES;f.bezelStyle=NSTextFieldRoundedBezel;f.editable=YES;f.selectable=YES;f.cell.usesSingleLineMode=YES;}
   }
   if(view==host.editing||([view isKindOfClass:ChompPopUpButton.class]&&[(ChompPopUpButton *)view chompTracking])){[accepted addObject:key];continue;}
   NSRect r=NSMakeRect([d[@"x"] doubleValue],[d[@"y"] doubleValue],[d[@"width"] doubleValue],[d[@"height"] doubleValue]);
   NSRect nextFrame=[host convertRect:ConvertWebRect(handle,container,r) fromView:container];if(!NSEqualRects(view.frame,nextFrame))view.frame=nextFrame;
   // Position changes are not appearance changes. Retain AppKit cells, images, menus and hover state during scrolling.
   NSMutableDictionary *presentation=[d mutableCopy];[presentation removeObjectForKey:@"x"];[presentation removeObjectForKey:@"y"];presentation[@"dark"]=@(dark);
   if([objc_getAssociatedObject(view,&ControlPresentationKey) isEqual: presentation]){[accepted addObject:key];continue;}
   view.toolTip=label;
   if([view isKindOfClass:NSControl.class]){NSControl *c=(NSControl *)view;c.enabled=![d[@"disabled"] boolValue];c.controlSize=r.size.height<23?NSControlSizeSmall:NSControlSizeRegular;}
   if([view isKindOfClass:ChompPopUpButton.class]){
    ChompPopUpButton *p=(ChompPopUpButton *)view;
    if(!ConfigurePopup(p,d[@"options"],value.integerValue)){[view removeFromSuperview];[host.controls removeObjectForKey:key];continue;}
   }else if([view isKindOfClass:NSButton.class]){
    NSButton *b=(NSButton *)view;BOOL selected=[d[@"selected"] boolValue],icon=[d[@"image"] length]>0; BOOL iconOnly=[d[@"iconOnly"] boolValue],sidebar=[d[@"sidebar"] boolValue];b.title=iconOnly?@"":label;b.image=nil;b.alignment=sidebar?NSTextAlignmentLeft:NSTextAlignmentCenter;
    if([kind isEqual:@"check"]||[kind isEqual:@"radio"]){[b setButtonType:[kind isEqual:@"radio"]?NSButtonTypeRadio:NSButtonTypeSwitch];b.title=@"";b.state=selected?NSControlStateValueOn:NSControlStateValueOff;b.contentTintColor=teal;}
    else if([kind isEqual:@"disclosure"]){[b setButtonType:NSButtonTypePushOnPushOff];b.bezelStyle=NSBezelStyleDisclosure;b.title=label;b.state=selected?NSControlStateValueOn:NSControlStateValueOff;}
    else{
     [b setButtonType:NSButtonTypeMomentaryPushIn];
     BOOL flat=[kind isEqual:@"tool"]||[kind isEqual:@"toolbar"];
     if(flat){
      // One NSGlassEffectView belongs to the rail or command group. Never
      // put an additional glass bezel around any of its glyph controls.
      b.bezelStyle=NSBezelStyleRegularSquare;b.bordered=NO;
      b.wantsLayer=YES;
      b.layer.cornerRadius=MIN(r.size.width,r.size.height)/2.0;
      b.layer.borderWidth=0;b.layer.shadowOpacity=0;
      ChompActionButton *action=(ChompActionButton *)b;
      action.chompFlatTool=YES;action.chompSelected=selected;action.chompDark=dark;
      action.chompHovered=b.window.isKeyWindow&&NSPointInRect([b convertPoint:b.window.mouseLocationOutsideOfEventStream fromView:nil],b.bounds);
      [action refreshToolHighlight];
      b.contentTintColor=selected?(dark?[NSColor colorWithWhite:.16 alpha:1]:NSColor.whiteColor):NSColor.labelColor;
     }else{
      ((ChompActionButton *)b).chompFlatTool=NO;
      b.bezelStyle=sidebar&&!selected?NSBezelStyleAccessoryBar:NSBezelStyleGlass;
      b.bordered=!sidebar||selected;
      b.borderShape=iconOnly&&fabs(r.size.width-r.size.height)<2?NSControlBorderShapeCircle:NSControlBorderShapeCapsule;
      BOOL primary=[d[@"primary"] boolValue];b.tintProminence=primary?NSTintProminencePrimary:NSTintProminenceAutomatic;b.bezelColor=primary?teal:nil;b.contentTintColor=primary?(dark?ControlColor(@"#102b25"):NSColor.whiteColor):selected?teal:nil;
     }
     if(icon){NSData *png=[[NSData alloc]initWithBase64EncodedString:d[@"image"] options:0];NSImage *image=[[NSImage alloc]initWithData:png];if(!image){[view removeFromSuperview];[host.controls removeObjectForKey:key];continue;}image.size=NSMakeSize(18,18);[image setTemplate:YES];b.image=image;b.imagePosition=iconOnly?NSImageOnly:NSImageLeft;}}
   }else if([view isKindOfClass:NSSwitch.class]){[(NSSwitch *)view setContinuous:NO];[(NSSwitch *)view setState:[d[@"selected"] boolValue]?NSControlStateValueOn:NSControlStateValueOff];}

   else if([view isKindOfClass:NSSegmentedControl.class]){NSSegmentedControl *p=(NSSegmentedControl *)view;NSArray *opts=d[@"options"];p.segmentCount=opts.count;p.segmentStyle=NSSegmentStyleAutomatic;p.trackingMode=NSSegmentSwitchTrackingSelectOne;for(NSUInteger i=0;i<opts.count;i++){[p setLabel:opts[i][@"label"] forSegment:i];[p setEnabled:![opts[i][@"disabled"] boolValue] forSegment:i];}p.selectedSegment=value.integerValue;p.selectedSegmentBezelColor=teal;}
   else if([view isKindOfClass:NSTextField.class]){NSTextField *f=(NSTextField *)view;f.stringValue=value?:@"";f.placeholderString=d[@"placeholder"];f.editable=![d[@"readonly"] boolValue];}
   else if([view isKindOfClass:NSScrollView.class]){NSScrollView *sc=(NSScrollView *)view;NSTextView *t=(NSTextView *)sc.documentView;t.string=value?:@"";t.editable=![d[@"readonly"] boolValue]&&![d[@"disabled"] boolValue];t.selectable=YES;t.frame=NSMakeRect(0,0,sc.contentSize.width,MAX(sc.contentSize.height,t.frame.size.height));}
   else if([view isKindOfClass:NSColorWell.class]){NSColor *c=ControlColor(value);if(c)[(NSColorWell *)view setColor:c];}
   else if([view isKindOfClass:NSProgressIndicator.class]){NSProgressIndicator *p=(NSProgressIndicator *)view;p.indeterminate=NO;p.minValue=0;p.maxValue=1;p.doubleValue=value.doubleValue;p.style=NSProgressIndicatorStyleBar;}
   objc_setAssociatedObject(view,&ControlPresentationKey,[presentation copy],OBJC_ASSOCIATION_RETAIN_NONATOMIC);[accepted addObject:key];
  }
  for(NSString *key in host.controls.allKeys)if(![accepted containsObject:key]){NSView *v=host.controls[key];if(v==host.editing){[host.window makeFirstResponder:handle];host.editing=nil;}[v removeFromSuperview];[host.controls removeObjectForKey:key];}
  [CATransaction commit];return ControlIDs(env,accepted);
 }}return ControlIDs(env,@[]);
}
