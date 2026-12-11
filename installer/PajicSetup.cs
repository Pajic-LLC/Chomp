using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shell;
using Forms = System.Windows.Forms;

[assembly: AssemblyTitle("Chomp Setup")]
[assembly: AssemblyCompany("Pajic LLC")]
[assembly: AssemblyProduct("Chomp")]
[assembly: AssemblyDescription("Pajic LLC software installer")]

internal static class Program {
    [STAThread]
    public static int Main(string[] args) {
        bool silent = Array.Exists(args, a => a == "/S");
        try {
            // Preserve the caller's original command line, especially NSIS /D=,
            // which must be last and may contain unquoted spaces.
            string raw = OriginalArguments();
            // Other explicitly supplied NSIS command-line options remain available.
            if (silent) return Backend.Run(raw);
            var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
            var window = new SetupWindow(raw, args);
            app.Run(window);
            return window.ExitCode;
        } catch (Exception ex) {
            if (!silent) MessageBox.Show(ex.Message, "Chomp Setup — Pajic LLC", MessageBoxButton.OK, MessageBoxImage.Error);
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
    static readonly Brush Ink = BrushOf("#F5F7F7"), Muted = BrushOf("#B7C2C4"), Accent = BrushOf("#35D2B6"),
        Dark = BrushOf("#151A20"), Panel = BrushOf("#20282D"), Line = BrushOf("#364348");
    readonly string originalArgs;
    readonly bool update, suppliedDirectory;
    readonly Grid body;
    readonly Border contentCard;
    readonly Button close;
    bool busy;
    string directoryOverride;
    public int ExitCode = 1;
    static SolidColorBrush BrushOf(string hex) { return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex)); }
    static Thickness T(double n) { return new Thickness(n); }
    static TextBlock Text(string s, double size, Brush color, bool strong = false) {
        return new TextBlock { Text = s, FontSize = size, Foreground = color, FontWeight = strong ? FontWeights.SemiBold : FontWeights.Normal, TextWrapping = TextWrapping.Wrap };
    }
    static void Place(Panel p, UIElement child, int row = 0, int col = 0) { Grid.SetRow(child,row); Grid.SetColumn(child,col); p.Children.Add(child); }
    static Border Rounded(Brush color, double radius) { return new Border { Background=color, CornerRadius=new CornerRadius(radius) }; }
    static Button Pill(string label, bool primary) {
        var b = new Button { Content=label, MinHeight=42, MinWidth=100, Padding=new Thickness(20,8,20,8), FontSize=14,
            FontWeight=FontWeights.SemiBold, Foreground=primary ? BrushOf("#102B25") : Ink, Background=primary ? Accent : Panel,
            BorderThickness=new Thickness(0), Cursor=Cursors.Hand, HorizontalContentAlignment=HorizontalAlignment.Center, VerticalContentAlignment=VerticalAlignment.Center };
        var frame = new FrameworkElementFactory(typeof(Border)); frame.Name="Frame";
        frame.SetValue(Border.CornerRadiusProperty,new CornerRadius(24));
        frame.SetBinding(Border.BackgroundProperty,new System.Windows.Data.Binding("Background"){RelativeSource=new System.Windows.Data.RelativeSource(System.Windows.Data.RelativeSourceMode.TemplatedParent)});
        frame.SetValue(Border.BorderThicknessProperty,new Thickness(1)); frame.SetValue(Border.BorderBrushProperty,Brushes.Transparent);
        var presenter = new FrameworkElementFactory(typeof(ContentPresenter));
        presenter.SetValue(ContentPresenter.HorizontalAlignmentProperty,HorizontalAlignment.Center);
        presenter.SetValue(ContentPresenter.VerticalAlignmentProperty,VerticalAlignment.Center); frame.AppendChild(presenter);
        var template = new ControlTemplate(typeof(Button)){VisualTree=frame};
        var hover=new Trigger{Property=UIElement.IsMouseOverProperty,Value=true}; hover.Setters.Add(new Setter(Border.BackgroundProperty,primary?BrushOf("#69E7D1"):BrushOf("#303D43"),"Frame")); template.Triggers.Add(hover);
        var press=new Trigger{Property=Button.IsPressedProperty,Value=true}; press.Setters.Add(new Setter(UIElement.OpacityProperty,.72,"Frame")); template.Triggers.Add(press);
        var focus=new Trigger{Property=UIElement.IsKeyboardFocusedProperty,Value=true}; focus.Setters.Add(new Setter(Border.BorderBrushProperty,Ink,"Frame")); template.Triggers.Add(focus);
        var disabled=new Trigger{Property=UIElement.IsEnabledProperty,Value=false}; disabled.Setters.Add(new Setter(UIElement.OpacityProperty,.42,"Frame")); template.Triggers.Add(disabled);
        b.Template=template; AutomationProperties.SetName(b,label); return b;
    }
    static Image IconImage() {
        var bitmap=new BitmapImage();
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Pajic.Setup.Icon")) {
            if(stream==null) throw new InvalidOperationException("Setup artwork is missing.");
            bitmap.BeginInit(); bitmap.CacheOption=BitmapCacheOption.OnLoad; bitmap.StreamSource=stream; bitmap.EndInit(); bitmap.Freeze();
        }
        return new Image { Source=bitmap, Width=138, Height=138, Stretch=Stretch.Uniform };
    }
    public SetupWindow(string raw,string[] args) {
        originalArgs=raw;
        update=Array.Exists(args, a=>a.Equals("--updated",StringComparison.OrdinalIgnoreCase));
        suppliedDirectory=raw.IndexOf("/D=",StringComparison.OrdinalIgnoreCase)>=0;
        Title="Chomp Setup"; Width=730; Height=454; MinWidth=620; MinHeight=400;
        WindowStartupLocation=WindowStartupLocation.CenterScreen; WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=false; Background=Dark; Foreground=Ink; FontFamily=new FontFamily("Segoe UI");
        // Native window chrome keeps taskbar behavior, shadows and system accessibility.
        WindowChrome.SetWindowChrome(this,new WindowChrome{CaptionHeight=0,ResizeBorderThickness=new Thickness(0),GlassFrameThickness=new Thickness(0),CornerRadius=new CornerRadius(16),UseAeroCaptionButtons=false});
        var outer=new Border { Background=Dark, BorderBrush=Line, BorderThickness=new Thickness(1), CornerRadius=new CornerRadius(16), Padding=new Thickness(20,12,20,18) };
        var layout=new Grid(); layout.RowDefinitions.Add(new RowDefinition{Height=new GridLength(42)}); layout.RowDefinitions.Add(new RowDefinition()); layout.RowDefinitions.Add(new RowDefinition{Height=new GridLength(30)}); outer.Child=layout; Content=outer;
        var titlebar=new Grid(); titlebar.ColumnDefinitions.Add(new ColumnDefinition()); titlebar.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(46)});
        var word=Text("PAJIC  /  SOFTWARE",11,Muted,true); word.VerticalAlignment=VerticalAlignment.Center; Place(titlebar,word);
        titlebar.MouseLeftButtonDown+=(s,e)=>{if(e.ChangedButton==MouseButton.Left && e.ButtonState==MouseButtonState.Pressed) {try{DragMove();}catch(InvalidOperationException){}}};
        close=Pill("×",false); close.MinWidth=36; close.MinHeight=30; close.Padding=T(0); close.Width=36; close.Height=30;
        AutomationProperties.SetName(close,"Close setup"); close.Click+=(s,e)=>Close(); Place(titlebar,close,0,1); Place(layout,titlebar);
        body=new Grid(); body.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(220)}); body.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(14)}); body.ColumnDefinitions.Add(new ColumnDefinition());
        var art=Rounded(new LinearGradientBrush((Color)ColorConverter.ConvertFromString("#173A36"),(Color)ColorConverter.ConvertFromString("#1B262C"),45),24);
        art.ClipToBounds=true; var artwork=new StackPanel{VerticalAlignment=VerticalAlignment.Center,HorizontalAlignment=HorizontalAlignment.Center};
        artwork.Children.Add(IconImage()); var name=Text("Chomp",32,Ink,true); name.TextAlignment=TextAlignment.Center; artwork.Children.Add(name);
        var sub=Text("IMAGE & GRAPHICS EDITOR",10,Accent,true); sub.TextAlignment=TextAlignment.Center; sub.Margin=new Thickness(0,7,0,0); artwork.Children.Add(sub); art.Child=artwork; Place(body,art);
        contentCard=Rounded(Panel,24); contentCard.Padding=T(24); Place(body,contentCard,0,2); Place(layout,body,1);
        var footer=Text("Pajic LLC  •  Made in Florida",11,Muted); footer.VerticalAlignment=VerticalAlignment.Bottom; Place(layout,footer,2);
        Closing+=(s,e)=>{if(busy)e.Cancel=true;}; PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Escape&&!busy){Close();e.Handled=true;}};
        Loaded+=(s,e)=>{ var source=PresentationSource.FromVisual(this); if(source!=null && SystemParameters.WorkArea.Width<Width) Width=SystemParameters.WorkArea.Width-16; if(SystemParameters.WorkArea.Height<Height) Height=SystemParameters.WorkArea.Height-16; };
        ShowWelcome();
        if(update) Loaded+=async(s,e)=>await Install();
    }
    StackPanel Page(string kicker,string title,string detail) {
        var stack=new StackPanel(); var step=Text(kicker,11,Accent,true); stack.Children.Add(step);
        var heading=Text(title,27,Ink,true); heading.Margin=new Thickness(0,7,0,8); stack.Children.Add(heading);
        var copy=Text(detail,14,Muted); copy.LineHeight=21; stack.Children.Add(copy);
        contentCard.Child=stack;
        if(SystemParameters.ClientAreaAnimation) { stack.Opacity=0; stack.BeginAnimation(UIElement.OpacityProperty,new DoubleAnimation(0,1,TimeSpan.FromMilliseconds(170))); }
        return stack;
    }
    void ShowWelcome() {
        var stack=Page(update?"UPDATE":"INSTALLATION",update?"Make it even better.":"Make something yours.",update?"Install the downloaded Chomp update. Your existing documents and settings stay in place.":"Your space for images, graphics and everything in between. Install Chomp on this PC.");
        var location=Text("Install location",12,Ink,true); location.Margin=new Thickness(0,20,0,5); stack.Children.Add(location);
        var path=Text(directoryOverride??(update||suppliedDirectory?"Existing or supplied location":"Recommended location (current user)"),12,Muted); path.MaxHeight=40; path.TextTrimming=TextTrimming.CharacterEllipsis; stack.Children.Add(path);
        if(!update&&!suppliedDirectory) {
            var change=Pill("Change location",false); change.HorizontalAlignment=HorizontalAlignment.Left; change.Margin=new Thickness(0,8,0,0);
            change.Click+=(s,e)=>{using(var picker=new Forms.FolderBrowserDialog()){picker.Description="Choose the parent folder for Chomp";picker.ShowNewFolderButton=true;if(picker.ShowDialog()==Forms.DialogResult.OK){directoryOverride=String.Equals(Path.GetFileName(picker.SelectedPath.TrimEnd(Path.DirectorySeparatorChar)),"Chomp",StringComparison.OrdinalIgnoreCase)?picker.SelectedPath:Path.Combine(picker.SelectedPath,"Chomp");ShowWelcome();}}}; stack.Children.Add(change);
        }
        var start=Pill(update?"Install update":"Install Chomp",true); start.Margin=new Thickness(0,19,0,0); start.Click+=async(s,e)=>await Install(); stack.Children.Add(start); start.IsDefault=true;
    }
    async Task Install() {
        if(busy)return;
        busy=true; close.IsEnabled=false;
        var stack=Page("IN PROGRESS",update?"Updating Chomp…":"Installing Chomp…","Preparing your application and finishing setup. Keep this window open.");
        var progress=new ProgressBar{IsIndeterminate=true,Height=7,Foreground=Accent,Background=Line,BorderThickness=T(0),Margin=new Thickness(0,26,0,12)}; stack.Children.Add(progress);
        stack.Children.Add(Text("Installation is running locally.",12,Muted));
        try {
            string args="/S"+(String.IsNullOrWhiteSpace(originalArgs)?"":" "+originalArgs);
            if(directoryOverride!=null) {
                if(directoryOverride.IndexOfAny(new[]{'"','\r','\n'})>=0)throw new InvalidOperationException("Invalid installation path.");
                args+=" /D="+directoryOverride;
            }
            int result=await Task.Run(()=>Backend.Run(args));
            if(result!=0)throw new InvalidOperationException("Installation did not complete (code "+result+").");
            ExitCode=0; busy=false; close.IsEnabled=true;
            var done=Page("COMPLETE","You're all set.","Chomp is ready. Open it from the Start menu whenever inspiration strikes.");
            var button=Pill("Done",true); button.Margin=new Thickness(0,28,0,0); button.Click+=(s,e)=>Close(); button.IsDefault=true; done.Children.Add(button);
            if(update) { var timer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromSeconds(2)};timer.Tick+=(s,e)=>{timer.Stop();Close();};timer.Start(); }
        } catch(Exception ex) {
            busy=false; close.IsEnabled=true; ExitCode=1;
            var failed=Page("SETUP INCOMPLETE","Something went wrong.",ex.Message);
            var back=Pill("Try again",true); back.Margin=new Thickness(0,22,0,0);back.Click+=(s,e)=>ShowWelcome();failed.Children.Add(back);
        }
    }
}
