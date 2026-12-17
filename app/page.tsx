import App from "@/components/App";
import { body, display } from "./fonts";

export default function Page() {
  return <App fonts={{ display: display.style.fontFamily, body: body.style.fontFamily }} />;
}
