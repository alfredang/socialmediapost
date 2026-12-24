// Public contact details, shared by the footer, the chat mascot and Support.
export const WHATSAPP_NUMBER = "6588666375";
export const WHATSAPP_LABEL = "+65 8866 6375";
export const SUPPORT_EMAIL = "enquiry@tertiaryinfotech.com";

export const whatsappLink = (text: string) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
