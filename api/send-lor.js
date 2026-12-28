const { Resend } = require('resend');

const resend = new Resend(process.env.RESEND_API_KEY);

module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { name, enrollment, programme, targetUni, pdfBase64 } = req.body;

    if (!name || !enrollment || !pdfBase64) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Basic size guard (~8MB)
    if (pdfBase64.length > 11_000_000) {
      return res.status(413).json({ error: 'PDF too large' });
    }

    const toEmail = process.env.RECOMMENDER_EMAIL;
    const fromEmail = process.env.FROM_EMAIL || 'onboarding@resend.dev';

    const subject = `LOR Request — ${name} (${enrollment})`;

    const html = `
      <div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#222;">
        <p>Dear Sir,</p>
        <p>Please find attached the Letter of Recommendation draft for
        <strong>${escapeHtml(name)}</strong> (Enrollment No.: ${escapeHtml(enrollment)})
        for admission to the <strong>${escapeHtml(programme || '')}</strong> at
        <strong>${escapeHtml(targetUni || '')}</strong>.</p>
        <p>Kindly review the draft and, if found satisfactory, approve it for upload to the
        university's LOR section. Please note that the university requires the LOR to be
        uploaded within the stipulated deadline mentioned in the application portal.</p>
        <p>Regards,<br/>${escapeHtml(name)}</p>
      </div>
    `;

    const filename = `LOR_${name.replace(/\s+/g, '_')}_${enrollment}.pdf`;

    const { data, error } = await resend.emails.send({
      from: `LOR Tool <${fromEmail}>`,
      to: [toEmail],
      subject,
      html,
      attachments: [
        {
          filename,
          content: pdfBase64.replace(/^data:application\/pdf;base64,/, ''),
        },
      ],
    });

    if (error) {
      console.error('Resend error:', error);
      return res.status(500).json({ error: error.message || 'Email send failed' });
    }

    return res.status(200).json({ ok: true, id: data?.id });
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}