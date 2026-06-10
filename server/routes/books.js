const express = require('express');
const { db } = require('../middleware/firebaseAdmin');

const router = express.Router();

const BOOKS_COLLECTION = 'books';

// GET /api/books — list all books
router.get('/', async (req, res) => {
  try {
    const snap = await db.collection(BOOKS_COLLECTION).orderBy('title').get();
    const books = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    res.json({ success: true, data: books });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/books/:id — get a single book
router.get('/:id', async (req, res) => {
  try {
    const doc = await db.collection(BOOKS_COLLECTION).doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ success: false, error: 'Book not found.' });
    res.json({ success: true, data: { id: doc.id, ...doc.data() } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/books — add a new book
router.post('/', async (req, res) => {
  try {
    const book = req.body;
    if (!book.title || !book.author) {
      return res.status(400).json({ success: false, error: 'title and author are required.' });
    }
    const ref = await db.collection(BOOKS_COLLECTION).add({
      ...book,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ success: true, data: { id: ref.id, ...book } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/books/:id — update a book
router.patch('/:id', async (req, res) => {
  try {
    const ref = db.collection(BOOKS_COLLECTION).doc(req.params.id);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ success: false, error: 'Book not found.' });
    await ref.update({ ...req.body, updatedAt: new Date().toISOString() });
    res.json({ success: true, message: 'Book updated.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/books/:id — delete a book
router.delete('/:id', async (req, res) => {
  try {
    const ref = db.collection(BOOKS_COLLECTION).doc(req.params.id);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ success: false, error: 'Book not found.' });
    await ref.delete();
    res.json({ success: true, message: 'Book deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
