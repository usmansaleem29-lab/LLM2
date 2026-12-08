import Chat from "../components/Chat";
import { MODELS, DEFAULT_MODEL } from "../lib/models";

export default function Home() {
  return <Chat models={MODELS} defaultModel={DEFAULT_MODEL} />;
}
