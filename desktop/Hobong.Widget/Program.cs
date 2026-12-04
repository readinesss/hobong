using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace Hobong.Widget;

// Offline appearance-only viewer. No network, webview, HR data, or write access.
internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.SequenceEqual(new[] { "--self-test" }))
        {
            try
            {
                var rgba = new byte[48 * 48 * 4];
                rgba[0] = 255;
                rgba[3] = 255;
                var json = JsonSerializer.SerializeToUtf8Bytes(new {
                    format = "hobong-widget-raster", version = 1,
                    width = 48, height = 48, rgba = Convert.ToBase64String(rgba)
                });
                using var stream = new MemoryStream(json);
                using var bitmap = RasterReader.Read(stream);
                if (bitmap.GetPixel(0, 0).R != 255 || bitmap.GetPixel(1, 0).A != 0) return 1;
                using var invalid = new MemoryStream("{}"u8.ToArray());
                try { using var rejected = RasterReader.Read(invalid); return 2; }
                catch (InvalidDataException) { return 0; }
            }
            catch { return 3; }
        }
        ApplicationConfiguration.Initialize();
        Application.Run(new CompanionWindow());
        return 0;
    }
}

internal static class RasterReader
{
    internal const int Side = 48;
    internal static Bitmap Read(Stream stream)
    {
        if (stream.Length > 20_000) throw new InvalidDataException("파일이 너무 커요.");
        using var doc = JsonDocument.Parse(stream, new JsonDocumentOptions { MaxDepth = 4 });
        var r = doc.RootElement;
        if (r.ValueKind != JsonValueKind.Object ||
            r.EnumerateObject().Count() != 5 ||
            r.GetProperty("format").GetString() != "hobong-widget-raster" ||
            r.GetProperty("version").GetInt32() != 1 ||
            r.GetProperty("width").GetInt32() != Side ||
            r.GetProperty("height").GetInt32() != Side)
            throw new InvalidDataException("외형 전용 파일을 선택해 주세요.");
        var rgba = r.GetProperty("rgba").GetBytesFromBase64();
        if (rgba.Length != Side * Side * 4) throw new InvalidDataException("픽셀 크기가 달라요.");
        for (int i = 3; i < rgba.Length; i += 4)
            if (rgba[i] != 0 && rgba[i] != 255) throw new InvalidDataException("픽셀 형식이 달라요.");
        var bitmap = new Bitmap(Side, Side, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
        for (int y = 0; y < Side; y++)
            for (int x = 0; x < Side; x++)
            {
                int i = (y * Side + x) * 4;
                bitmap.SetPixel(x, y, Color.FromArgb(rgba[i + 3], rgba[i], rgba[i + 1], rgba[i + 2]));
            }
        return bitmap;
    }
}

internal sealed class CompanionWindow : Form
{
    private readonly NotifyIcon tray;
    private readonly ContextMenuStrip menu;
    private Bitmap? image;
    private ClockPanel? clock;
    private bool passthrough;
    private bool exiting;
    private const int GwlExStyle = -20;
    private const int WsExTransparent = 0x20;
    private const int WsExLayered = 0x80000;

    [DllImport("user32.dll", EntryPoint = "GetWindowLongW", SetLastError = true)]
    private static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongW", SetLastError = true)]
    private static extern int SetWindowLong(IntPtr hwnd, int index, int value);

    internal CompanionWindow()
    {
        Text = "호봉이 · 외형 위젯 (시제품)";
        ClientSize = new Size(192, 192);
        MinimumSize = new Size(120, 145);
        FormBorderStyle = FormBorderStyle.FixedToolWindow;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(33, 40, 56);
        ForeColor = Color.White;
        DoubleBuffered = true;
        TopMost = true;
        menu = new ContextMenuStrip();
        menu.Items.Add("외형 파일 열기", null, (_, _) => Pick());
        menu.Items.Add("독립 시계 열기", null, (_, _) => {
            if (clock is null || clock.IsDisposed) clock = new ClockPanel();
            clock.Show();
            clock.Activate();
        });
        menu.Items.Add("항상 위 전환", null, (_, _) => TopMost = !TopMost);
        foreach (double opacity in new[] { 1.0, 0.7, 0.4 })
        {
            double value = opacity;
            menu.Items.Add($"투명도 {value:P0}", null, (_, _) => {
                if (passthrough) Unlock();
                Opacity = value;
            });
        }
        menu.Items.Add("클릭 통과 켜기", null, (_, _) => EnablePassThrough());
        menu.Items.Add("클릭 통과 해제 · 복귀", null, (_, _) => Unlock());
        menu.Items.Add("종료", null, (_, _) => { exiting = true; Close(); });
        ContextMenuStrip = menu;
        tray = new NotifyIcon {
            Icon = SystemIcons.Application,
            Text = "호봉이 외형 위젯 · 복귀 메뉴",
            ContextMenuStrip = menu,
            Visible = true,
        };
        tray.DoubleClick += (_, _) => Unlock();
        DoubleClick += (_, _) => Pick();
    }

    private void Pick()
    {
        Unlock();
        using var dialog = new OpenFileDialog {
            Filter = "호봉이 외형 파일 (*.json)|*.json",
            CheckFileExists = true,
            Multiselect = false,
        };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        try
        {
            using var stream = File.OpenRead(dialog.FileName);
            var next = RasterReader.Read(stream);
            image?.Dispose();
            image = next;
            Invalidate();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException
            or InvalidOperationException or KeyNotFoundException or FormatException or OverflowException)
        {
            MessageBox.Show(this, "외형 파일을 읽지 못했어요. 기존 그림은 유지해요.",
                "호봉이", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private void EnablePassThrough()
    {
        if (!tray.Visible || passthrough) return;
        Opacity = Math.Min(Opacity, 0.99);
        int style = GetWindowLong(Handle, GwlExStyle);
        _ = SetWindowLong(Handle, GwlExStyle, style | WsExLayered | WsExTransparent);
        passthrough = (GetWindowLong(Handle, GwlExStyle) & WsExTransparent) != 0;
        if (!passthrough) MessageBox.Show(this, "클릭 통과를 켜지 못했어요.");
    }

    private void Unlock()
    {
        int style = GetWindowLong(Handle, GwlExStyle);
        _ = SetWindowLong(Handle, GwlExStyle, style & ~WsExTransparent);
        passthrough = false;
        Opacity = 1;
        Show();
        Activate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (image is null)
        {
            TextRenderer.DrawText(e.Graphics, "두 번 눌러 외형 파일 열기", Font,
                ClientRectangle, ForeColor, TextFormatFlags.HorizontalCenter |
                TextFormatFlags.VerticalCenter | TextFormatFlags.WordBreak);
            return;
        }
        int scale = Math.Max(1, Math.Min(ClientSize.Width, ClientSize.Height) / RasterReader.Side);
        int size = scale * RasterReader.Side;
        e.Graphics.InterpolationMode = InterpolationMode.NearestNeighbor;
        e.Graphics.PixelOffsetMode = PixelOffsetMode.Half;
        e.Graphics.DrawImage(image, new Rectangle((ClientSize.Width - size) / 2,
            (ClientSize.Height - size) / 2, size, size));
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!exiting && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnFormClosing(e);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            tray.Visible = false;
            tray.Dispose();
            menu.Dispose();
            image?.Dispose();
            clock?.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal sealed class ClockPanel : Form
{
    private readonly Label label;
    private readonly System.Windows.Forms.Timer timer;
    internal ClockPanel()
    {
        Text = "호봉이 · 독립 시계";
        ClientSize = new Size(220, 90);
        FormBorderStyle = FormBorderStyle.FixedToolWindow;
        StartPosition = FormStartPosition.CenterScreen;
        TopMost = true;
        label = new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
            Font = new Font(SystemFonts.DefaultFont.FontFamily, 18) };
        Controls.Add(label);
        timer = new System.Windows.Forms.Timer { Interval = 1000 };
        timer.Tick += (_, _) => UpdateClock();
        VisibleChanged += (_, _) => {
            if (Visible) { UpdateClock(); timer.Start(); }
            else timer.Stop();
        };
    }

    private void UpdateClock()
    {
        var text = DateTime.Now.ToString("yyyy-MM-dd\\nHH:mm");
        if (label.Text != text) label.Text = text;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { timer.Stop(); timer.Dispose(); }
        base.Dispose(disposing);
    }
}
