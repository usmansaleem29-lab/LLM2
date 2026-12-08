import "./globals.css";

export const metadata = {
  title: "Groq Chat",
  description: "A fast ChatGPT-style chatbot powered by Groq.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
