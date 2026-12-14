using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shell;
using Ellipse = System.Windows.Shapes.Ellipse;
using System.Windows.Threading;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

[assembly: AssemblyTitle("Chomp Setup")]
[assembly: AssemblyCompany("Pajic LLC")]
[assembly: AssemblyProduct("Chomp")]
[assembly: AssemblyDescription("Chomp Setup")]

internal static class Program {
    [STAThread]
    public static int Main(string[] args) {
        bool silent = Array.Exists(args, a => a == "/S");
#if SETUP_PREVIEW
        bool preview = args.Length == 2 && args[0] == "--render-setup-previews";
#endif
        try {
            // Preserve the caller's original command line, especially NSIS /D=,
            // which must be last and may contain unquoted spaces.
            string raw = OriginalArguments();
            // Other explicitly supplied NSIS command-line options remain available.
            if (silent) return Backend.Run(raw);
            var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
#if SETUP_PREVIEW
            if (preview) {
                SetupWindow.RenderPreviews(args[1]); return 0;
            }
#endif
            var window = new SetupWindow(raw, args);
            app.Run(window);
            return window.ExitCode;
        } catch (Exception ex) {
#if SETUP_PREVIEW
            if (preview) { Console.Error.WriteLine(ex); return 1; }
#endif
            if (!silent) MessageBox.Show(ex.Message, "Chomp Setup", MessageBoxButton.OK, MessageBoxImage.Error);
            return 1;
        }
    }
    internal static string OriginalArguments() {
        string s = Environment.CommandLine;
        int i;
        if (s.StartsWith("\"")) { i = s.IndexOf('"', 1); if (i < 0) return ""; i++; }
        else { i = s.IndexOf(' '); if (i < 0) return ""; }
        return s.Substring(i).TrimStart();
    }
}
internal static class Backend {
    internal static int Run(string args) {
        string dir = Path.Combine(Path.GetTempPath(), "Pajic-Chomp-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        string exe = Path.Combine(dir, "Chomp-install.exe");
        try {
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream("Pajic.Setup.Payload"))
            using (FileStream output = new FileStream(exe, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                if (input == null) throw new InvalidOperationException("The installation package is missing.");
                input.CopyTo(output);
            }
            var info = new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = dir };
            using (Process p = Process.Start(info)) {
                if (p == null) throw new InvalidOperationException("The installation process could not be started.");
                p.WaitForExit();
                return p.ExitCode;
            }
        } finally {
            try { File.Delete(exe); Directory.Delete(dir, false); } catch (IOException) {} catch (UnauthorizedAccessException) {}
        }
    }
}

internal sealed class SetupWindow : Window {
    // Keep the installer palette in step with src/styles/chomp3.css.
    enum Appearance { System, Light, Dark }
    enum Stage { Welcome, Installing, Complete, Failed }
    sealed class Palette {
        public Brush Bg, Surface, Ink, Muted, Line, Control, Accent, Action, ActionInk, Hover, SecondaryHover, Art, ArtLine;
        public static Palette Create(bool dark, bool highContrast) {
            if (highContrast) return new Palette {
                Bg=SystemColors.WindowBrush, Surface=SystemColors.WindowBrush, Ink=SystemColors.WindowTextBrush,
                Muted=SystemColors.WindowTextBrush, Line=SystemColors.WindowTextBrush, Control=SystemColors.ControlBrush,
                Accent=SystemColors.HighlightBrush, Action=SystemColors.HighlightBrush, ActionInk=SystemColors.HighlightTextBrush,
                Hover=SystemColors.HighlightBrush, SecondaryHover=SystemColors.ControlBrush,
                Art=SystemColors.WindowBrush, ArtLine=SystemColors.WindowTextBrush
            };
            return new Palette {
                Bg=B(dark?"#1C1C20":"#E8E8EC"), Surface=B(dark?"#29292F":"#F7F7FA"),
                Ink=B(dark?"#F5F5F8":"#24242B"), Muted=B(dark?"#C5C5CE":"#53535F"),
                Line=B(dark?"#484851":"#D0D0D9"), Control=B(dark?"#35353E":"#E9E9EF"),
                Accent=B(dark?"#35D2B6":"#006B5A"), Action=B(dark?"#35D2B6":"#007B68"),
                ActionInk=B(dark?"#102B25":"#FFFFFF"), Hover=B(dark?"#59E0C8":"#006958"),
                SecondaryHover=B(dark?"#484851":"#DADAE3"), Art=B(dark?"#203C38":"#DCEFE9"),
                ArtLine=B(dark?"#365E57":"#B4D9D0")
            };
        }
    }
    readonly string originalArgs;
    readonly bool update, suppliedDirectory;
    readonly DispatcherTimer appearanceTimer;
    Appearance appearance=Appearance.System;
    Stage stage=Stage.Welcome;
    Palette colors;
    bool dark, highContrast, busy;
    string directoryOverride, failureMessage;
    public int ExitCode=1;
    static SolidColorBrush B(string value) {
        var brush=new SolidColorBrush((Color)ColorConverter.ConvertFromString(value)); brush.Freeze(); return brush;
    }
    static Thickness T(double n) { return new Thickness(n); }
    static bool SystemDark() {
        // This is the Windows app appearance setting, not the taskbar setting.
        // Wine/CrossOver may not provide it; default to the native system color.
        try {
            using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")) {
                if(key!=null) { object v=key.GetValue("AppsUseLightTheme"); if(v is int) return (int)v==0; }
            }
        } catch(System.Security.SecurityException) {} catch(UnauthorizedAccessException) {}
        var c=SystemColors.WindowColor;
        return .2126*c.R+.7152*c.G+.0722*c.B<128;
    }
    bool WantsDark() { return appearance==Appearance.Dark || appearance==Appearance.System&&SystemDark(); }
    static TextBlock Text(string s,double size,Brush color,bool strong=false) {
        return new TextBlock { Text=s,FontSize=size,Foreground=color,FontWeight=strong?FontWeights.SemiBold:FontWeights.Normal,TextWrapping=TextWrapping.Wrap };
    }
    static void Place(System.Windows.Controls.Panel p,UIElement child,int row=0,int col=0) {
        Grid.SetRow(child,row); Grid.SetColumn(child,col); p.Children.Add(child);
    }
    static Border Rounded(Brush color,double radius) { return new Border { Background=color,CornerRadius=new CornerRadius(radius) }; }
    Button Pill(string label,bool primary,bool compact=false,bool selected=false) {
        var b=new Button {
            Content=label,MinHeight=compact?30:42,MinWidth=compact?0:110,Padding=compact?new Thickness(10,4,10,4):new Thickness(19,8,19,8),
            FontSize=compact?11:14,FontWeight=FontWeights.SemiBold,Foreground=primary?colors.ActionInk:colors.Ink,
            Background=primary?colors.Action:selected?colors.Surface:colors.Control,BorderThickness=T(0),Cursor=Cursors.Hand,
            HorizontalContentAlignment=HorizontalAlignment.Center,VerticalContentAlignment=VerticalAlignment.Center
        };
        var frame=new FrameworkElementFactory(typeof(Border)); frame.Name="Frame";
        frame.SetValue(Border.CornerRadiusProperty,new CornerRadius(compact?15:22));
        frame.SetBinding(Border.BackgroundProperty,new System.Windows.Data.Binding("Background"){RelativeSource=new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent)});
        frame.SetBinding(Border.PaddingProperty,new System.Windows.Data.Binding("Padding"){RelativeSource=new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent)});
        frame.SetValue(Border.BorderThicknessProperty,T(1)); frame.SetValue(Border.BorderBrushProperty,Brushes.Transparent);
        var presenter=new FrameworkElementFactory(typeof(ContentPresenter));
        presenter.SetValue(ContentPresenter.HorizontalAlignmentProperty,HorizontalAlignment.Center);
        presenter.SetValue(ContentPresenter.VerticalAlignmentProperty,VerticalAlignment.Center); frame.AppendChild(presenter);
        var template=new ControlTemplate(typeof(Button)){VisualTree=frame};
        var hover=new Trigger{Property=UIElement.IsMouseOverProperty,Value=true}; hover.Setters.Add(new Setter(Border.BackgroundProperty,primary?colors.Hover:colors.SecondaryHover,"Frame")); template.Triggers.Add(hover);
        var press=new Trigger{Property=Button.IsPressedProperty,Value=true}; press.Setters.Add(new Setter(UIElement.OpacityProperty,.76,"Frame")); template.Triggers.Add(press);
        var focus=new Trigger{Property=UIElement.IsKeyboardFocusedProperty,Value=true}; focus.Setters.Add(new Setter(Border.BorderBrushProperty,colors.Accent,"Frame")); template.Triggers.Add(focus);
        var disabled=new Trigger{Property=UIElement.IsEnabledProperty,Value=false}; disabled.Setters.Add(new Setter(UIElement.OpacityProperty,.45,"Frame")); template.Triggers.Add(disabled);
        b.Template=template; AutomationProperties.SetName(b,label); return b;
    }
    static BitmapSource cachedIcon;
    static BitmapSource ProductIcon() {
        if(cachedIcon!=null)return cachedIcon;
        var bitmap=new BitmapImage();
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Pajic.Setup.Icon")) {
            if(stream==null) throw new InvalidOperationException("Setup artwork is missing.");
            bitmap.BeginInit(); bitmap.CacheOption=BitmapCacheOption.OnLoad; bitmap.StreamSource=stream; bitmap.EndInit(); bitmap.Freeze();
        }
        cachedIcon=bitmap;return cachedIcon;
    }
    static string VersionLabel() {
        var attributes=Assembly.GetExecutingAssembly().GetCustomAttributes(typeof(AssemblyInformationalVersionAttribute),false);
        return attributes.Length==0?"":((AssemblyInformationalVersionAttribute)attributes[0]).InformationalVersion;
    }
    public SetupWindow(string raw,string[] args) {
        originalArgs=raw; update=Array.Exists(args,a=>a.Equals("--updated",StringComparison.OrdinalIgnoreCase));
        suppliedDirectory=raw.IndexOf("/D=",StringComparison.OrdinalIgnoreCase)>=0;
        Title="Chomp Setup"; Width=730; Height=480; MinWidth=530; MinHeight=340;
        WindowStartupLocation=WindowStartupLocation.CenterScreen; WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=false; FontFamily=new FontFamily("Segoe UI"); UseLayoutRounding=true; SnapsToDevicePixels=true;
        Icon=ProductIcon();
        WindowChrome.SetWindowChrome(this,new WindowChrome{CaptionHeight=0,ResizeBorderThickness=T(0),GlassFrameThickness=T(0),CornerRadius=new CornerRadius(12),UseAeroCaptionButtons=false});
        appearanceTimer=new DispatcherTimer{Interval=TimeSpan.FromSeconds(1)};
        appearanceTimer.Tick+=(s,e)=>RefreshAppearance();
        Closed+=(s,e)=>appearanceTimer.Stop();
        Closing+=(s,e)=>{if(busy)e.Cancel=true;};
        PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Escape&&!busy){Close();e.Handled=true;}};
        Loaded+=(s,e)=>{
            Width=Math.Max(MinWidth,Math.Min(Width,SystemParameters.WorkArea.Width-16));
            Height=Math.Max(MinHeight,Math.Min(Height,SystemParameters.WorkArea.Height-16));
            appearanceTimer.Start();
        };
        Rebuild(false);
        if(update) Loaded+=async(s,e)=>await Install();
    }
    void RefreshAppearance() {
        if(WantsDark()!=dark||SystemParameters.HighContrast!=highContrast) Rebuild(false);
    }
    void ChangeAppearance(Appearance next) {
        if(appearance==next)return;
        appearance=next; Rebuild(false);
        if(Content is FrameworkElement) {
            var selected=FindNameInTree((DependencyObject)Content,"Appearance"+next) as Button;
            if(selected!=null)selected.Focus();
        }
    }
    static DependencyObject FindNameInTree(DependencyObject root,string name) {
        var e=root as FrameworkElement;if(e!=null&&e.Name==name)return e;
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(root);i++){var hit=FindNameInTree(VisualTreeHelper.GetChild(root,i),name);if(hit!=null)return hit;}
        return null;
    }
    FrameworkElement Art() {
        // One restrained editorial illustration, derived from the real product
        // icon. No fabricated branding, stock images, or faux acrylic APIs.
        var art=Rounded(colors.Art,24); art.ClipToBounds=true; art.BorderBrush=colors.ArtLine; art.BorderThickness=T(1);
        var composition=new Grid { MinHeight=228 };
        var ring=new Ellipse{Width=198,Height=198,Stroke=colors.ArtLine,StrokeThickness=1,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
        composition.Children.Add(ring);
        composition.Children.Add(new Ellipse{Width=164,Height=164,Stroke=colors.ArtLine,StrokeThickness=1,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center});
        var icon=new Image{Source=ProductIcon(),Width=126,Height=126,Stretch=Stretch.Uniform,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
        RenderOptions.SetBitmapScalingMode(icon,BitmapScalingMode.HighQuality); composition.Children.Add(icon);
        art.Child=composition; return art;
    }
    void Rebuild(bool animate) {
        dark=WantsDark(); highContrast=SystemParameters.HighContrast; colors=Palette.Create(dark,highContrast);
        Background=colors.Bg; Foreground=colors.Ink;
        var outer=new Border{Background=colors.Surface,BorderBrush=colors.Line,BorderThickness=T(1),Padding=new Thickness(24,14,24,17)};
        var layout=new Grid(); layout.RowDefinitions.Add(new RowDefinition{Height=GridLength.Auto}); layout.RowDefinitions.Add(new RowDefinition()); layout.RowDefinitions.Add(new RowDefinition{Height=GridLength.Auto});
        outer.Child=layout; Content=outer;
        var header=new Grid{Margin=new Thickness(0,0,0,14)};
        header.ColumnDefinitions.Add(new ColumnDefinition()); header.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto}); header.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
        var brand=Text("Chomp Setup",13,colors.Ink,true); brand.VerticalAlignment=VerticalAlignment.Center; Place(header,brand);
        brand.MouseLeftButtonDown+=(s,e)=>{if(e.ButtonState==MouseButtonState.Pressed){try{DragMove();}catch(InvalidOperationException){}}};
        var themes=Rounded(colors.Control,17);themes.Padding=T(2);themes.Margin=new Thickness(0,0,10,0);
        var choices=new StackPanel{Orientation=Orientation.Horizontal};
        foreach(Appearance value in Enum.GetValues(typeof(Appearance))) {
            var selected=value==appearance;var button=Pill(value.ToString(),selected,true,selected);button.Name="Appearance"+value;
            button.ToolTip=value==Appearance.System?"Follow Windows app appearance":"Use "+value.ToString().ToLowerInvariant()+" appearance";
            AutomationProperties.SetName(button,value+" appearance"+(selected?", selected":""));button.Click+=(s,e)=>ChangeAppearance(value);choices.Children.Add(button);
        }
        themes.Child=choices; Place(header,themes,0,1);
        var close=Pill("×",false,true);close.Width=32;close.Height=32;close.FontSize=19;close.Padding=T(0);close.IsEnabled=!busy;
        AutomationProperties.SetName(close,"Close setup");close.Click+=(s,e)=>Close();Place(header,close,0,2);Place(layout,header);
        var body=new Grid();body.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(210)});body.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(28)});body.ColumnDefinitions.Add(new ColumnDefinition());
        var hero=Art();hero.VerticalAlignment=VerticalAlignment.Center;Place(body,hero);
        var scroll=new ScrollViewer{VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,VerticalContentAlignment=VerticalAlignment.Center,PanningMode=PanningMode.VerticalOnly};
        var content=new StackPanel{Margin=new Thickness(0,4,6,4),VerticalAlignment=VerticalAlignment.Center};
        scroll.Content=content;Place(body,scroll,0,2);Place(layout,body,1);
        BuildPage(content);
        var footer=new Grid{Margin=new Thickness(0,16,0,0)};
        footer.ColumnDefinitions.Add(new ColumnDefinition());footer.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
        var about=Text("",11,colors.Muted);about.HorizontalAlignment=HorizontalAlignment.Left;about.VerticalAlignment=VerticalAlignment.Center;
        var aboutLink=new Hyperlink(new Run("About")){Foreground=colors.Muted,TextDecorations=null,Cursor=Cursors.Hand};
        AutomationProperties.SetName(aboutLink,"About Chomp");
        aboutLink.MouseEnter+=(s,e)=>{aboutLink.Foreground=colors.Ink;aboutLink.TextDecorations=TextDecorations.Underline;};
        aboutLink.MouseLeave+=(s,e)=>{if(!aboutLink.IsKeyboardFocused){aboutLink.Foreground=colors.Muted;aboutLink.TextDecorations=null;}};
        aboutLink.GotKeyboardFocus+=(s,e)=>{aboutLink.Foreground=colors.Ink;aboutLink.TextDecorations=TextDecorations.Underline;};
        aboutLink.LostKeyboardFocus+=(s,e)=>{if(!aboutLink.IsMouseOver){aboutLink.Foreground=colors.Muted;aboutLink.TextDecorations=null;}};
        aboutLink.Click+=(s,e)=>MessageBox.Show(this,"Chomp\n"+VersionLabel()+"\n\nPajic LLC","About Chomp",MessageBoxButton.OK,MessageBoxImage.Information);
        about.Inlines.Add(aboutLink);Place(footer,about);
        var florida=Text("Made in Florida",11,colors.Muted);florida.VerticalAlignment=VerticalAlignment.Center;Place(footer,florida,0,1);Place(layout,footer,2);
        if(animate&&SystemParameters.ClientAreaAnimation&&!highContrast){content.Opacity=0;content.BeginAnimation(UIElement.OpacityProperty,new DoubleAnimation(0,1,TimeSpan.FromMilliseconds(140)));}
    }
    void Heading(StackPanel content,string title,string detail) {
        var heading=Text(title,32,colors.Ink,true);heading.Margin=new Thickness(0,0,0,8);content.Children.Add(heading);
        var copy=Text(detail,14,colors.Muted);copy.LineHeight=21;content.Children.Add(copy);
    }
    void BuildPage(StackPanel content) {
        if(stage==Stage.Welcome){
            Heading(content,update?"Update Chomp":"Install Chomp",update?"Bring Chomp up to date while keeping your documents and settings.":"Your space for images, graphics and creative work.");
            var version=Text(VersionLabel(),11,colors.Muted);version.Margin=new Thickness(0,8,0,0);content.Children.Add(version);
            var location=Text("Installation location",12,colors.Ink,true);location.Margin=new Thickness(0,24,0,7);content.Children.Add(location);
            var field=Rounded(colors.Control,13);field.Padding=new Thickness(12,10,10,10);
            var row=new Grid();row.ColumnDefinitions.Add(new ColumnDefinition());row.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
            string display=directoryOverride??(update?"Existing installation":suppliedDirectory?"Location supplied at launch":"Recommended location");
            var path=Text(display,12,colors.Ink);path.VerticalAlignment=VerticalAlignment.Center;path.MaxHeight=56;path.TextTrimming=TextTrimming.CharacterEllipsis;path.ToolTip=display;Place(row,path);
            if(!update&&!suppliedDirectory) {
                var change=Pill("Change…",false,true);change.Margin=new Thickness(7,0,0,0);
                change.Click+=(s,e)=>ChooseDirectory();Place(row,change,0,1);
            }
            field.Child=row;content.Children.Add(field);
            var start=Pill(update?"Install update":"Install Chomp",true);start.Margin=new Thickness(0,22,0,0);start.Click+=async(s,e)=>await Install();start.IsDefault=true;content.Children.Add(start);
            var note=Text(update?"Your current installation will be updated.":"A Start menu shortcut will be created.",11,colors.Muted);note.Margin=new Thickness(0,9,0,0);content.Children.Add(note);
        } else if(stage==Stage.Installing) {
            Heading(content,update?"Updating Chomp…":"Installing Chomp…","Setting up the application on this PC.");
            var progress=new ProgressBar{IsIndeterminate=true,Height=7,Foreground=colors.Action,Background=colors.Control,BorderThickness=T(0),Margin=new Thickness(0,26,0,12)};
            AutomationProperties.SetName(progress,"Installation in progress");content.Children.Add(progress);
            content.Children.Add(Text("Keep setup open until installation completes.",12,colors.Muted));
        } else if(stage==Stage.Complete) {
            Heading(content,update?"Chomp is up to date.":"You're ready to create.",update?"The update has been installed successfully.":"Chomp is installed. Find it in the Windows Start menu.");
            var button=Pill("Done",true);button.Margin=new Thickness(0,26,0,0);button.Click+=(s,e)=>Close();button.IsDefault=true;content.Children.Add(button);
        } else {
            Heading(content,"Installation incomplete","Chomp could not finish setup.");
            var message=Text(failureMessage??"The installation did not complete.",12,colors.Muted);message.Margin=new Thickness(0,16,0,0);content.Children.Add(message);
            var button=Pill("Try again",true);button.Margin=new Thickness(0,22,0,0);button.Click+=(s,e)=>{stage=Stage.Welcome;Rebuild(true);};button.IsDefault=true;content.Children.Add(button);
        }
    }
    void ChooseDirectory() {
        using(var picker=new Forms.FolderBrowserDialog()){
            picker.Description="Choose the parent folder for Chomp";picker.ShowNewFolderButton=true;
            if(picker.ShowDialog()==Forms.DialogResult.OK){
                directoryOverride=String.Equals(System.IO.Path.GetFileName(picker.SelectedPath.TrimEnd(System.IO.Path.DirectorySeparatorChar)),"Chomp",StringComparison.OrdinalIgnoreCase)?picker.SelectedPath:System.IO.Path.Combine(picker.SelectedPath,"Chomp");
                Rebuild(false);
            }
        }
    }
    async Task Install() {
        if(busy)return;busy=true;stage=Stage.Installing;Rebuild(true);
        try{
            string args="/S"+(String.IsNullOrWhiteSpace(originalArgs)?"":" "+originalArgs);
            if(directoryOverride!=null){
                if(directoryOverride.IndexOfAny(new[]{'"','\r','\n'})>=0)throw new InvalidOperationException("Invalid installation path.");
                args+=" /D="+directoryOverride;
            }
            int result=await Task.Run(()=>Backend.Run(args));
            if(result!=0)throw new InvalidOperationException("Installation did not complete (code "+result+").");
            ExitCode=0;busy=false;stage=Stage.Complete;Rebuild(true);
            if(update){var timer=new DispatcherTimer{Interval=TimeSpan.FromSeconds(2)};timer.Tick+=(s,e)=>{timer.Stop();Close();};timer.Start();}
        }catch(Exception ex){busy=false;ExitCode=1;failureMessage=ex.Message;stage=Stage.Failed;Rebuild(true);}
    }
#if SETUP_PREVIEW
    // Smoke-only entry point: render the actual setup view, without invoking NSIS.
    internal static void RenderPreviews(string output) {
        Directory.CreateDirectory(output);
        var window=new SetupWindow("",new string[0]);
        foreach(Appearance mode in new[]{Appearance.Light,Appearance.Dark}){
            window.appearance=mode;
            foreach(Stage page in new[]{Stage.Welcome,Stage.Installing,Stage.Complete,Stage.Failed}){
                window.stage=page;window.busy=page==Stage.Installing;window.failureMessage="Installation did not complete (code 2).";
                window.Rebuild(false);
                var element=(FrameworkElement)window.Content;
                element.Measure(new Size(730,480));element.Arrange(new Rect(0,0,730,480));element.UpdateLayout();
                var bitmap=new RenderTargetBitmap(730,480,96,96,PixelFormats.Pbgra32);bitmap.Render(element);
                var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(bitmap));
                using(var stream=File.Create(System.IO.Path.Combine(output,mode.ToString().ToLowerInvariant()+"-"+page.ToString().ToLowerInvariant()+".png"))){png.Save(stream);}
            }
        }
        window.busy=false;window.Close();
    }
#endif
}
