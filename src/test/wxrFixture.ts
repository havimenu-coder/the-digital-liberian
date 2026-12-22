// Builds small WordPress (WXR 1.2) export files for tests.
export const wxrItem = (o: {
  id: string; title: string; slug?: string; status?: string; type?: string; creator?: string;
  date?: string; cats?: string[]; tags?: string[]; content?: string; thumb?: string;
}) => `
  <item>
    <title><![CDATA[${o.title}]]></title>
    <link>https://www.thedigital-librarian.com/${o.slug ?? o.id}/</link>
    <dc:creator><![CDATA[${o.creator ?? 'sylvester'}]]></dc:creator>
    <content:encoded><![CDATA[${o.content ?? '<p>Body text for the article.</p>'}]]></content:encoded>
    <excerpt:encoded><![CDATA[]]></excerpt:encoded>
    <wp:post_id>${o.id}</wp:post_id>
    <wp:post_date><![CDATA[${o.date ?? '2021-03-04 23:30:00'}]]></wp:post_date>
    <wp:post_name><![CDATA[${o.slug ?? ''}]]></wp:post_name>
    <wp:status><![CDATA[${o.status ?? 'publish'}]]></wp:status>
    <wp:post_type><![CDATA[${o.type ?? 'post'}]]></wp:post_type>
    ${(o.cats ?? []).map(c => `<category domain="category" nicename="${c}"><![CDATA[${c}]]></category>`).join('')}
    ${(o.tags ?? []).map(t => `<category domain="post_tag" nicename="${t}"><![CDATA[${t}]]></category>`).join('')}
    ${o.thumb ? `<wp:postmeta><wp:meta_key><![CDATA[_thumbnail_id]]></wp:meta_key><wp:meta_value><![CDATA[${o.thumb}]]></wp:meta_value></wp:postmeta>` : ''}
  </item>`;

export const wxr = (items: string) => `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">
<channel>
  <title>The Digital Librarian</title>
  <link>https://www.thedigital-librarian.com</link>
  <wp:wxr_version>1.2</wp:wxr_version>
  <wp:author><wp:author_id>1</wp:author_id><wp:author_login><![CDATA[sylvester]]></wp:author_login>
    <wp:author_display_name><![CDATA[Sylvester I. Ebhonu]]></wp:author_display_name></wp:author>
  <wp:author><wp:author_id>2</wp:author_id><wp:author_login><![CDATA[guest1]]></wp:author_login>
    <wp:author_display_name><![CDATA[]]></wp:author_display_name>
    <wp:author_first_name><![CDATA[Ada]]></wp:author_first_name><wp:author_last_name><![CDATA[Guest]]></wp:author_last_name></wp:author>
  ${items}
  <item><title>a.png</title><wp:post_id>99</wp:post_id><wp:post_type><![CDATA[attachment]]></wp:post_type>
    <wp:attachment_url><![CDATA[https://www.thedigital-librarian.com/wp-content/uploads/2021/03/a.png]]></wp:attachment_url></item>
</channel></rss>`;
