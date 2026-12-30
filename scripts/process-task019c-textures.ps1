param(
  [string]$WorkDir = "C:\Users\Admin\.gemini\antigravity\brain\f9759c7a-aa67-45a4-afd2-8b56e5d07077\scratch\task019c_work"
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null

$csCode = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class EntityTextureStyler {
    private static byte Clamp(double v) {
        if (v < 0) return 0;
        if (v > 255) return 255;
        return (byte)Math.Round(v);
    }

    public static void ResizePng(string inPath, string outPath, int maxDim) {
        using (Bitmap src = new Bitmap(inPath)) {
            int w = src.Width, h = src.Height;
            int nw = w, nh = h;
            if (w > maxDim || h > maxDim) {
                double sc = Math.Min((double)maxDim / w, (double)maxDim / h);
                nw = (int)Math.Round(w * sc);
                nh = (int)Math.Round(h * sc);
            }
            using (Bitmap dst = new Bitmap(nw, nh, PixelFormat.Format32bppArgb)) {
                using (Graphics g = Graphics.FromImage(dst)) {
                    g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.HighQuality;
                    g.DrawImage(src, 0, 0, nw, nh);
                }
                dst.Save(outPath, ImageFormat.Png);
            }
        }
    }

    // Aeliana Guide Dress: Luminous Ivory + Aethelgard Emerald Green + Warm Gold Fantasy Trim
    public static void StyleAelianaDress(string inPath, string outPath) {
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

                    double lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
                    double shade = Math.Pow(Math.Max(0.12, Math.Min(1.0, lum)), 0.95);

                    bool isGoldTrim = (ny >= 0.875 && ny <= 0.905) || (ny >= 0.445 && ny <= 0.470) || (ny >= 0.255 && ny <= 0.275);
                    bool isEmeraldSkirt = (ny > 0.470 && ny < 0.875) || (ny > 0.905);
                    bool isAetherRibbon = (Math.Abs(nx - 0.50) <= 0.025 && ny >= 0.275 && ny <= 0.58);

                    double tr, tg, tb;
                    if (isGoldTrim) {
                        tr = 236 * shade; tg = 194 * shade; tb = 88 * shade;
                    } else if (isAetherRibbon) {
                        tr = 56 * (0.55 + 0.45 * shade); tg = 218 * (0.55 + 0.45 * shade); tb = 198 * (0.55 + 0.45 * shade);
                    } else if (isEmeraldSkirt) {
                        tr = 24 * shade; tg = 118 * shade; tb = 98 * shade;
                    } else {
                        // Crisp Warm Ivory Fantasy Blouse
                        tr = 244 * shade; tg = 241 * shade; tb = 230 * shade;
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

    // Aeliana Hair: Radiant Warm Honey-Blonde / Soft Champagne Anime Hair
    public static void StyleAelianaHair(string inPath, string outPath) {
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
                for (int x = 0; x < 1024; x++) {
                    int idx = y * data.Stride + x * 4;
                    byte b = buf[idx], g = buf[idx + 1], r = buf[idx + 2], a = buf[idx + 3];
                    if (a == 0) continue;
                    double lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
                    double s = Math.Pow(Math.Max(0.15, Math.Min(1.0, lum * 1.18)), 0.90);
                    buf[idx]     = Clamp(152 * s); // B
                    buf[idx + 1] = Clamp(206 * s); // G
                    buf[idx + 2] = Clamp(244 * s); // R
                }
            }
            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }

    // Aeliana Boots: Warm Saddle Leather & Gold Buckle
    public static void StyleAelianaShoes(string inPath, string outPath) {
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
            for (int i = 0; i < bytes; i += 4) {
                if (buf[i + 3] == 0) continue;
                double lum = (0.299 * buf[i + 2] + 0.587 * buf[i + 1] + 0.114 * buf[i]) / 255.0;
                double s = Math.Max(0.18, Math.Min(1.0, lum * 1.1));
                buf[i]     = Clamp(48 * s);
                buf[i + 1] = Clamp(78 * s);
                buf[i + 2] = Clamp(118 * s);
            }
            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }

    // KayKit 1K Atlas Tint Utility (preserves clean stylized color blocks while creating distinct faction palettes)
    public static void TintAtlas(string inPath, string outPath, string mode) {
        using (Bitmap src = new Bitmap(inPath))
        using (Bitmap bmp = new Bitmap(Math.Min(1024, src.Width), Math.Min(1024, src.Height), PixelFormat.Format32bppArgb)) {
            int w = bmp.Width, h = bmp.Height;
            using (Graphics g = Graphics.FromImage(bmp)) {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.DrawImage(src, 0, 0, w, h);
            }
            Rectangle rect = new Rectangle(0, 0, w, h);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int bytes = Math.Abs(data.Stride) * h;
            byte[] buf = new byte[bytes];
            Marshal.Copy(data.Scan0, buf, 0, bytes);

            for (int i = 0; i < bytes; i += 4) {
                if (buf[i + 3] == 0) continue;
                double r = buf[i + 2], g = buf[i + 1], b = buf[i];
                double maxC = Math.Max(r, Math.Max(g, b));
                double minC = Math.Min(r, Math.Min(g, b));
                double sat = maxC > 1 ? (maxC - minC) / maxC : 0;
                double lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;

                if (mode == "boss_ruin") {
                    // Transform Knight blue/silver armor into Ancient Ruin Stone, Oxidized Bronze & Cyan-Gold Runes
                    if (b > r * 1.15 && sat > 0.20) {
                        // Blue cloth/cape/plume -> Luminous Ancient Aether Teal/Cyan
                        r = 28 + 38 * lum;
                        g = 135 + 95 * lum;
                        b = 155 + 90 * lum;
                    } else if (r > b * 1.25 && g > b * 1.10 && sat > 0.22) {
                        // Warm gold/yellow trims -> Antique Burnished Ruin Gold
                        r = Math.Min(255, r * 1.05 + 15);
                        g = g * 0.88 + 10;
                        b = b * 0.55;
                    } else {
                        // Armor plates -> Weathered Obsidian-Granite & Aged Bronze
                        double stone = 52 + 128 * Math.Pow(lum, 1.15);
                        r = stone * 0.92;
                        g = stone * 0.95;
                        b = stone * 0.88;
                    }
                } else if (mode == "elite_skeleton") {
                    // Preserve warm ivory skull & ribcage bones while turning mage hat/robe Royal Abyssal Violet-Crimson
                    bool isIvoryBone = (lum > 0.52 && r >= g * 0.95 && g >= b * 0.95 && sat < 0.36);
                    if (isIvoryBone) {
                        r = Math.Min(255, r * 1.03);
                        g = g * 0.98;
                        b = b * 0.90;
                    } else if (sat > 0.22 || b > r * 1.08) {
                        // Hat / Robe / Cloak -> Deep Royal Abyssal Violet & Crimson-Gold
                        r = 98 + 112 * lum;
                        g = 24 + 34 * lum;
                        b = 124 + 108 * lum;
                    } else {
                        // Dark leather / obsidian trims
                        r = r * 0.82;
                        g = g * 0.72;
                        b = b * 0.98;
                    }
                } else if (mode == "blacksmith") {
                    // Transform Barbarian palette -> Warm Forge Leather, Charcoal Iron & Ember Apron
                    if (b > r * 1.15 && sat > 0.18) {
                        // Cool colors -> Forge Ember Rust-Orange
                        r = 165 * lum + 30;
                        g = 72 * lum + 12;
                        b = 34 * lum;
                    } else {
                        // Warm slightly for forge lighting harmony
                        r = Math.Min(255, r * 1.04);
                        g = g * 0.96;
                        b = b * 0.88;
                    }
                }

                buf[i]     = Clamp(b);
                buf[i + 1] = Clamp(g);
                buf[i + 2] = Clamp(r);
            }
            Marshal.Copy(buf, 0, data.Scan0, bytes);
            bmp.UnlockBits(data);
            bmp.Save(outPath, ImageFormat.Png);
        }
    }
}
"@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing

$tasksPath = Join-Path $WorkDir "texture_tasks.json"
if (-not (Test-Path $tasksPath)) {
  throw "Missing texture_tasks.json in $WorkDir"
}

$tasks = Get-Content $tasksPath -Raw | ConvertFrom-Json
foreach ($t in $tasks) {
  switch ($t.op) {
    "resize"         { [EntityTextureStyler]::ResizePng($t.inPath, $t.outPath, [int]$t.maxDim) }
    "aeliana_dress"  { [EntityTextureStyler]::StyleAelianaDress($t.inPath, $t.outPath) }
    "aeliana_hair"   { [EntityTextureStyler]::StyleAelianaHair($t.inPath, $t.outPath) }
    "aeliana_shoes"  { [EntityTextureStyler]::StyleAelianaShoes($t.inPath, $t.outPath) }
    "tint_atlas"     { [EntityTextureStyler]::TintAtlas($t.inPath, $t.outPath, $t.mode) }
    default          { throw "Unknown op: $($t.op)" }
  }
}
Write-Host "Processed $($tasks.Count) Task 019-C textures cleanly."
