const express = require('express');
const PDFDocument = require('pdfkit');
const { db } = require('../middleware/firebaseAdmin');

const router = express.Router();

const NOTIFICATIONS_COLLECTION = 'notifications';

// GET /api/receipts/:receiptId — fetch receipt data
router.get('/:receiptId', async (req, res) => {
  try {
    const snap = await db
      .collection(NOTIFICATIONS_COLLECTION)
      .where('receiptId', '==', req.params.receiptId)
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(404).json({ success: false, error: 'Receipt not found.' });
    }

    const data = snap.docs[0].data();
    res.json({
      success: true,
      data: {
        receiptId: data.receiptId,
        transactionId: data.transactionId,
        borrowerName: data.borrowerName,
        bookTitle: data.bookTitle,
        bookAuthor: data.bookAuthor,
        borrowDate: data.borrowDate,
        dueDate: data.dueDate,
        approvedBy: data.approvedBy,
        approvedAt: data.approvedAt,
        status: 'Approved',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/receipts/:receiptId/pdf — generate and stream PDF
router.get('/:receiptId/pdf', async (req, res) => {
  try {
    const snap = await db
      .collection(NOTIFICATIONS_COLLECTION)
      .where('receiptId', '==', req.params.receiptId)
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(404).json({ success: false, error: 'Receipt not found.' });
    }

    const d = snap.docs[0].data();
    const approvedAt = d.approvedAt ? new Date(d.approvedAt).toLocaleString() : 'N/A';

    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="receipt-${d.receiptId ?? req.params.receiptId}.pdf"`
    );

    doc.pipe(res);

    // Header
    doc
      .fontSize(22)
      .fillColor('#059669')
      .font('Helvetica-Bold')
      .text('BlockLib', 50, 50);
    doc
      .fontSize(10)
      .fillColor('#64748b')
      .font('Helvetica')
      .text('Blockchain Library Management System', 50, 76);

    doc.moveTo(50, 100).lineTo(545, 100).strokeColor('#e2e8f0').lineWidth(1).stroke();

    // Title
    doc
      .fontSize(18)
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .text('Official Borrow Receipt', 50, 115, { align: 'center' });

    doc
      .fontSize(10)
      .fillColor('#64748b')
      .font('Helvetica')
      .text(`Receipt ID: ${d.receiptId ?? req.params.receiptId}`, 50, 142, { align: 'center' });

    if (d.transactionId) {
      doc
        .fontSize(10)
        .fillColor('#64748b')
        .text(`Transaction ID: ${d.transactionId}`, 50, 156, { align: 'center' });
    }

    // Status badge area
    doc
      .roundedRect(200, 172, 195, 24, 12)
      .fillColor('#d1fae5')
      .fill();
    doc
      .fontSize(11)
      .fillColor('#065f46')
      .font('Helvetica-Bold')
      .text('✓  APPROVED', 200, 178, { width: 195, align: 'center' });

    doc.moveTo(50, 208).lineTo(545, 208).strokeColor('#e2e8f0').lineWidth(1).stroke();

    const addSection = (label, startY) => {
      doc
        .fontSize(8)
        .fillColor('#94a3b8')
        .font('Helvetica-Bold')
        .text(label.toUpperCase(), 50, startY);
      return startY + 16;
    };

    const addRow = (label, value, y) => {
      doc.fontSize(11).fillColor('#64748b').font('Helvetica').text(label, 50, y);
      doc.fontSize(11).fillColor('#0f172a').font('Helvetica-Bold').text(value ?? '—', 280, y);
      doc.moveTo(50, y + 16).lineTo(545, y + 16).strokeColor('#f1f5f9').lineWidth(0.5).stroke();
      return y + 22;
    };

    let y = 220;

    y = addSection('Borrower Information', y);
    y = addRow('Full Name', d.borrowerName, y) + 6;

    y = addSection('Book Details', y);
    y = addRow('Title', d.bookTitle, y);
    y = addRow('Author', d.bookAuthor, y) + 6;

    y = addSection('Loan Period', y);
    y = addRow('Borrow Date', d.borrowDate, y);

    doc.fontSize(11).fillColor('#64748b').font('Helvetica').text('Due Date', 50, y);
    doc.fontSize(11).fillColor('#e11d48').font('Helvetica-Bold').text(d.dueDate ?? '—', 280, y);
    doc.moveTo(50, y + 16).lineTo(545, y + 16).strokeColor('#f1f5f9').lineWidth(0.5).stroke();
    y += 28;

    y = addSection('Approval Details', y);
    y = addRow('Approved By', d.approvedBy ?? 'Librarian', y);
    y = addRow('Date & Time Approved', approvedAt, y);
    y = addRow('Status', 'Approved ✓', y) + 12;

    // Footer
    doc.moveTo(50, y + 10).lineTo(545, y + 10).strokeColor('#cbd5e1').lineWidth(0.5).dash(5).stroke();
    doc
      .fontSize(9)
      .fillColor('#94a3b8')
      .font('Helvetica')
      .text('BlockLib — Blockchain Library Management System', 50, y + 18, { align: 'center' });
    doc
      .text('This receipt is digitally generated and blockchain-verified.', 50, y + 30, { align: 'center' });
    doc
      .text(`Generated on ${new Date().toLocaleString()}`, 50, y + 42, { align: 'center' });

    doc.end();
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
