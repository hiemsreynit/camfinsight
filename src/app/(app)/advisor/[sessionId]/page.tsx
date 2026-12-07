import { Suspense } from "react";
import { Conversation } from "@/features/advisor/conversation";

export const instant = false;

export function generateStaticParams() {
  return [{ sessionId: "session" }];
}

export default function ConversationPage({ params }: PageProps<"/advisor/[sessionId]">) {
  return (
    <Suspense fallback={null}>
      <Open params={params} />
    </Suspense>
  );
}

async function Open({ params }: { params: PageProps<"/advisor/[sessionId]">["params"] }) {
  const { sessionId } = await params;
  return <Conversation session_id={sessionId} />;
}
