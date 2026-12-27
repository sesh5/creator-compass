export const SITE_URL = "https://creatorarena.lovable.app";

/**
 * Shown on the privacy, terms and help pages once it is filled in. YouTube's rules for apps that use
 * its data ask for contact details on the privacy page.
 */
export const CONTACT_EMAIL = "";

/** Title, description and address for a page anyone can read. */
export function publicPage(path: string, title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE_URL + path },
    ],
    links: [{ rel: "canonical", href: SITE_URL + path }],
  };
}
