const express = require('express');
const nodemailer = require('nodemailer');
const { db } = require('../middleware/firebaseAdmin');
require('dotenv').config();

const router = express.Router();

const NOTIFICATIONS_COLLECTION = 'notifications';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// POST /api/email/send-receipt
// Body: { receiptId, toEmail }
router.post('/send-receipt', async (req, res) => {
  try {
    const { receiptId, toEmail } = req.body;
    if (!receiptId || !toEmail) {
      return res.status(400).json({ success: false, error: 'receiptId and toEmail are required.' });
    }

    const snap = await db
      .collection(NOTIFICATIONS_COLLECTION)
      .where('receiptId', '==', receiptId)
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(404).json({ success: false, error: 'Receipt not found.' });
    }

    const d = snap.docs[0].data();
    const approvedAt = d.approvedAt ? new Date(d.approvedAt).toLocaleString() : 'N/A';

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
    .card { background: #fff; border-radius: 16px; max-width: 540px; margin: 0 auto; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #059669, #0d9488); padding: 24px 32px; }
    .header h1 { color: #fff; margin: 0; font-size: 22px; }
    .header p { color: rgba(255,255,255,0.75); margin: 4px 0 0; font-size: 13px; }
    .body { padding: 28px 32px; }
    .status { display: inline-block; background: #d1fae5; color: #065f46; border-radius: 999px; padding: 6px 18px; font-size: 12px; font-weight: 700; text-transform: uppercase; margin-bottom: 20px; }
    .section-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #94a3b8; margin: 16px 0 8px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #64748b; }
    .value { font-weight: 600; color: #0f172a; }
    .due { color: #e11d48; }
    .footer { background: #f8fafc; border-top: 1px dashed #cbd5e1; padding: 16px 32px; text-align: center; font-size: 11px; color: #94a3b8; }
    .ids { background: #f1f5f9; border-radius: 10px; padding: 12px 16px; margin-top: 16px; font-family: monospace; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>BlockLib</h1>
      <p>Blockchain Library Management System</p>
    </div>
    <div class="body">
      <p style="font-size:15px;font-weight:700;margin:0 0 8px">Your Borrow Receipt</p>
      <p style="font-size:13px;color:#64748b;margin:0 0 16px">Your borrow request has been approved. Here are your receipt details.</p>
      <span class="status">✓ Approved</span>

      <div class="section-label">Borrower</div>
      <div class="row"><span class="label">Full Name</span><span class="value">${d.borrowerName ?? '—'}</span></div>

      <div class="section-label">Book Details</div>
      <div class="row"><span class="label">Title</span><span class="value">${d.bookTitle ?? '—'}</span></div>
      <div class="row"><span class="label">Author</span><span class="value">${d.bookAuthor ?? '—'}</span></div>

      <div class="section-label">Loan Period</div>
      <div class="row"><span class="label">Borrow Date</span><span class="value">${d.borrowDate ?? '—'}</span></div>
      <div class="row"><span class="label">Due Date</span><span class="value due">${d.dueDate ?? '—'}</span></div>

      <div class="section-label">Approval</div>
      <div class="row"><span class="label">Approved By</span><span class="value">${d.approvedBy ?? 'Librarian'}</span></div>
      <div class="row"><span class="label">Date & Time</span><span class="value">${approvedAt}</span></div>

      <div class="ids">
        Receipt ID: ${d.receiptId ?? '—'}<br/>
        ${d.transactionId ? `Transaction ID: ${d.transactionId}` : ''}
      </div>
    </div>
    <div class="footer">
      BlockLib — Blockchain Library Management System<br/>
      This receipt is digitally generated and blockchain-verified.
    </div>
  </div>
</body>
</html>`;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: toEmail,
      subject: `BlockLib Borrow Receipt — ${d.bookTitle ?? 'Book'}`,
      html,
    });

    res.json({ success: true, message: `Receipt sent to ${toEmail}.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
