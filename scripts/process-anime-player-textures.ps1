param(
  [string]$WorkDir = "C:\Users\Admin\.gemini\antigravity\brain\f9759c7a-aa67-45a4-afd2-8b56e5d07077\scratch\vrm_inspect\processed"
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null

function Resize-Png {
  param([string]$InPath, [string]$OutPath, [int]$MaxDim = 1024)
  $src = [System.Drawing.Bitmap]::FromFile($InPath)
  try {
    $w = $src.Width
    $h = $src.Height
    if ($w -le $MaxDim -and $h -le $MaxDim) {
      $src.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
      return
    }
    $scale = [Math]::Min($MaxDim / [double]$w, $MaxDim / [double]$h)
    $nw = [int][Math]::Round($w * $scale)
    $nh = [int][Math]::Round($h * $scale)
    $dst = New-Object System.Drawing.Bitmap($nw, $nh, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $g = [System.Drawing.Graphics]::FromImage($dst)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.DrawImage($src, 0, 0, $nw, $nh)
      $g.Dispose()
      $dst.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $dst.Dispose()
    }
  } finally {
    $src.Dispose()
  }
}

# Fast LockBits C# helper for pixel-accurate Anime Fantasy Swordsman outfit recoloring (Dark Navy / Silver / White / Aether Blue)
$csCode = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class AnimeTextureStyler {
    private static byte Clamp(double v) {
        if (v < 0) return 0;
        if (v > 255) return 255;
        return (byte)Math.Round(v);
    }

    public static void StyleSwordsmanTops(string inPath, string outPath) {
        using (Bitmap src = new Bitmap(inPath))
        using (Bitmap bmp = new Bitmap(1024, 1024, PixelFormat.Format32bppArgb)) {
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(src, 0, 0, 1024, 1024);
            }
            Rectangle rect = new Rectangle(0, 0, 1024, 1024);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int bytes = Math.Abs(data.Stride) * 1024;
            byte[] buf = new byte[bytes];
            Marshal.Copy(data.Scan0, buf, 0, bytes);

            for (int y = 0; y < 1024; y++) {
                double ny = y / 1024.0;
                for (int x = 0; x < 1024; x++) {
                    double nx = x / 1024.0;
                    int idx = y * data.Stride + x * 4;
                    byte b = buf[idx], g = buf[idx + 1], r = buf[idx + 2], a = buf[idx + 3];
                    if (a == 0) continue;

                    // Preserve original cloth luminance & creases
                    double lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
                    double shade = Math.Pow(Math.Max(0.08, Math.Min(1.0, lum)), 1.15);

                    // UV regions of VRoid M00_006_01_Tops_01:
                    // - Sleeve cuffs: ny in [0.38, 0.45] on left (nx < 0.31) & right (nx > 0.69)
                    // - Bottom hem band: ny in [0.90, 0.96]
                    // - Hood / high fantasy collar: ny < 0.36 && nx in [0.24, 0.76]
                    // - Shoulder armor panels: ny in [0.08, 0.19] on left/right sleeve caps
                    bool isSleeveCuff = (ny >= 0.385 && ny <= 0.445) && (nx < 0.31 || nx > 0.69);
                    bool isCuffAccent = (ny >= 0.376 && ny < 0.388) && (nx < 0.31 || nx > 0.69);
                    bool isBottomHem = (ny >= 0.905 && ny <= 0.965);
                    bool isHemAccent = (ny >= 0.896 && ny < 0.908);
                    bool isCollarInner = (ny >= 0.29 && ny <= 0.39 && nx >= 0.32 && nx <= 0.68);
                    bool isShoulderCap = (ny >= 0.08 && ny <= 0.185) && (nx < 0.31 || nx > 0.69);
                    bool isDrawstring = (ny >= 0.41 && ny <= 0.64) && ((nx >= 0.31 && nx <= 0.37) || (nx >= 0.63 && nx <= 0.69));

                    // Chest center Aether emblem diamond (front torso center around nx=0.50, ny=0.61)
                    double dxC = Math.Abs(nx - 0.50) * 1.4;
                    double dyC = Math.Abs(ny - 0.60);
                    double distDiamond = dxC + dyC;
                    bool isChestCrestOuter = (distDiamond <= 0.058 && distDiamond >= 0.044);
                    bool isChestCrestCore = (distDiamond <= 0.026);
                    bool isCenterPlacket = (Math.Abs(nx - 0.50) <= 0.012 && ny >= 0.51 && ny <= 0.895);
                    bool isPlacketTrim = (Math.Abs(nx - 0.50) > 0.012 && Math.Abs(nx - 0.50) <= 0.018 && ny >= 0.51 && ny <= 0.895);

                    double tr, tg, tb;
                    if (isCuffAccent || isHemAccent || isChestCrestCore || isDrawstring) {
                        // Luminous Aether Blue accents (#38bdf8)
                        tr = 58 * (0.55 + 0.45 * shade);
                        tg = 198 * (0.55 + 0.45 * shade);
                        tb = 255 * (0.60 + 0.40 * shade);
                    } else if (isSleeveCuff || isBottomHem || isCollarInner || isChestCrestOuter || isPlacketTrim) {
                        // Crisp Silver-White Fantasy Trim (#dce6f5)
                        tr = 224 * shade;
                        tg = 232 * shade;
                        tb = 246 * shade;
                    } else if (isShoulderCap || isCenterPlacket) {
                        // Reinforced Deep Steel Navy (#25385a)
                        tr = 42 * shade;
                        tg = 64 * shade;
                        tb = 104 * shade;
                    } else {
                        // Main Anime Swordsman Coat: Rich Dark Navy (#172542)
                        tr = 26 * shade;
                        tg = 41 * shade;
                        tb = 74 * shade;
                    }

                    buf[idx] = Clamp(tb);
                    buf[idx + 1] = Clamp(tg);
                    buf[idx + 2] = Clamp(tr);
                }
            }

            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }

    public static void StyleSwordsmanBottoms(string inPath, string outPath) {
        using (Bitmap src = new Bitmap(inPath))
        using (Bitmap bmp = new Bitmap(1024, 1024, PixelFormat.Format32bppArgb)) {
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(src, 0, 0, 1024, 1024);
            }
            Rectangle rect = new Rectangle(0, 0, 1024, 1024);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int bytes = Math.Abs(data.Stride) * 1024;
            byte[] buf = new byte[bytes];
            Marshal.Copy(data.Scan0, buf, 0, bytes);

            for (int y = 0; y < 1024; y++) {
                double ny = y / 1024.0;
                for (int x = 0; x < 1024; x++) {
                    double nx = x / 1024.0;
                    int idx = y * data.Stride + x * 4;
                    byte b = buf[idx], g = buf[idx + 1], r = buf[idx + 2], a = buf[idx + 3];
                    if (a == 0) continue;

                    // Keep crisp silver buckle & belt at top (ny < 0.105)
                    if (ny < 0.105) {
                        if (nx > 0.45 && nx < 0.55) {
                            // Silver buckle with faint cool tint
                            buf[idx] = Clamp(b * 1.04);
                            buf[idx + 1] = Clamp(g * 1.01);
                            buf[idx + 2] = Clamp(r * 0.96);
                        }
                        continue;
                    }
                    // Shift dark trousers slightly toward crisp midnight navy
                    buf[idx] = Clamp(b * 1.16 + 8);
                    buf[idx + 1] = Clamp(g * 1.02 + 2);
                    buf[idx + 2] = Clamp(r * 0.92);
                }
            }

            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }

    public static void StyleSwordsmanShoes(string inPath, string outPath) {
        using (Bitmap src = new Bitmap(inPath))
        using (Bitmap bmp = new Bitmap(512, 512, PixelFormat.Format32bppArgb)) {
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(src, 0, 0, 512, 512);
            }
            Rectangle rect = new Rectangle(0, 0, 512, 512);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int bytes = Math.Abs(data.Stride) * 512;
            byte[] buf = new byte[bytes];
            Marshal.Copy(data.Scan0, buf, 0, bytes);

            for (int y = 0; y < 512; y++) {
                double ny = y / 512.0;
                for (int x = 0; x < 512; x++) {
                    int idx = y * data.Stride + x * 4;
                    byte b = buf[idx], g = buf[idx + 1], r = buf[idx + 2], a = buf[idx + 3];
                    if (a == 0) continue;
                    // Cool dark navy leather with subtle silver-blue metallic sheen on highlights
                    double lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
                    if (ny > 0.34 && ny < 0.38) {
                        // Subtle silver boot strap accent
                        buf[idx] = Clamp(215 * (0.4 + lum));
                        buf[idx + 1] = Clamp(195 * (0.4 + lum));
                        buf[idx + 2] = Clamp(182 * (0.4 + lum));
                    } else {
                        buf[idx] = Clamp(b * 1.18 + 10);
                        buf[idx + 1] = Clamp(g * 1.02 + 4);
                        buf[idx + 2] = Clamp(r * 0.90);
                    }
                }
            }

            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }
}
"@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing

$rawDir = Join-Path $WorkDir "raw"
$outDir = Join-Path $WorkDir "styled"
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

# Resize 2K body textures to 1K
Resize-Png -InPath (Join-Path $rawDir "img_15.png") -OutPath (Join-Path $outDir "img_15.png") -MaxDim 1024
Resize-Png -InPath (Join-Path $rawDir "img_16.png") -OutPath (Join-Path $outDir "img_16.png") -MaxDim 1024

# Style outfit textures into Dark Navy / Silver / White / Aether Blue Swordsman attire
[AnimeTextureStyler]::StyleSwordsmanTops((Join-Path $rawDir "img_17.png"), (Join-Path $outDir "img_17.png"))
[AnimeTextureStyler]::StyleSwordsmanBottoms((Join-Path $rawDir "img_18.png"), (Join-Path $outDir "img_18.png"))
[AnimeTextureStyler]::StyleSwordsmanShoes((Join-Path $rawDir "img_19.png"), (Join-Path $outDir "img_19.png"))

Write-Output "Processed 1K PBR & Anime Swordsman outfit textures into $outDir"
