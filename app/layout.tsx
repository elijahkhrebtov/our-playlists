import "./globals.css";
export const metadata = { title: "Наша сотня" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-[701px]:grid min-[701px]:grid-cols-[280px_1fr]">
        {children}
      </body>
    </html>
  );
}
