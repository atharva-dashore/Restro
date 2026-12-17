import { MessagePage } from "@/components/ui/message-page";

export default function NotFound() {
  return (
    <MessagePage title="Page not found">
      <p className="text-tone-4">Check the link, or scan the QR code on your table again.</p>
    </MessagePage>
  );
}
