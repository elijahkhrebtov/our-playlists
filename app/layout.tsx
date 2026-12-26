import "@fontsource-variable/noto-sans-kr";
import "@fontsource-variable/golos-text";
import "./globals.css";
import "./matches.css";
import { ThemeProvider } from "next-themes";
export const metadata = { title: "Наша сотня" };
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
