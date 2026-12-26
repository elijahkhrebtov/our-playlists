import App from "../collection";
export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <App>{children}</App>;
}
