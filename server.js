const path = require('path');
const express = require('express');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.locals.formatStars = (score) => {
  const rounded = Math.round(Number(score) || 0);
  const filled = Math.max(0, Math.min(5, rounded));
  return '★'.repeat(filled) + '☆'.repeat(5 - filled);
};

async function getCompanyInfo() {
  const [rows] = await db.query(
    'SELECT id, name, description, address, phone FROM company ORDER BY id ASC LIMIT 1'
  );
  return (
    rows[0] || {
      id: 1,
      name: '아틀리에 루미에르',
      description: '프리미엄 인테리어 디자인 스튜디오입니다.',
      address: '',
      phone: '',
    }
  );
}

app.get('/', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    const [projects] = await db.query(`
      SELECT p.id, p.title, p.description, p.image, p.category,
             ROUND(AVG(r.rating), 1) AS avg_rating,
             COUNT(r.id) AS review_count
      FROM projects p
      LEFT JOIN reviews r ON p.id = r.project_id
      GROUP BY p.id, p.title, p.description, p.image, p.category
      ORDER BY p.id ASC
      LIMIT 3
    `);
    const [reviews] = await db.query(`
      SELECT r.id, r.project_id, r.name, r.rating, r.content,
             p.title AS project_title, p.category AS project_category
      FROM reviews r
      JOIN projects p ON r.project_id = p.id
      ORDER BY r.id DESC
      LIMIT 3
    `);

    res.render('index', {
      pageTitle: 'HOME',
      activeMenu: 'home',
      company,
      projects,
      reviews,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/about', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    res.render('about', {
      pageTitle: 'ABOUT',
      activeMenu: 'about',
      company,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/projects', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    const [projects] = await db.query(`
      SELECT p.id, p.title, p.description, p.image, p.category,
             ROUND(AVG(r.rating), 1) AS avg_rating,
             COUNT(r.id) AS review_count
      FROM projects p
      LEFT JOIN reviews r ON p.id = r.project_id
      GROUP BY p.id, p.title, p.description, p.image, p.category
      ORDER BY p.id ASC
    `);

    res.render('projects', {
      pageTitle: 'PROJECTS',
      activeMenu: 'projects',
      company,
      projects,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/projects/:id', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(404).send('요청하신 시공 사례를 찾을 수 없습니다.');
    }

    const [projectRows] = await db.query(
      `
      SELECT p.id, p.title, p.description, p.image, p.category,
             ROUND(AVG(r.rating), 1) AS avg_rating,
             COUNT(r.id) AS review_count
      FROM projects p
      LEFT JOIN reviews r ON p.id = r.project_id
      WHERE p.id = ?
      GROUP BY p.id, p.title, p.description, p.image, p.category
      `,
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).send('요청하신 시공 사례를 찾을 수 없습니다.');
    }

    const [reviews] = await db.query(
      `
      SELECT id, project_id, name, rating, content
      FROM reviews
      WHERE project_id = ?
      ORDER BY id DESC
      `,
      [projectId]
    );

    res.render('project_detail', {
      pageTitle: projectRows[0].title,
      activeMenu: 'projects',
      company,
      project: projectRows[0],
      reviews,
    });
  } catch (err) {
    next(err);
  }
});

app.get('/reviews', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    const [projectSummaries] = await db.query(`
      SELECT p.id, p.title, p.category,
             ROUND(AVG(r.rating), 1) AS avg_rating,
             COUNT(r.id) AS review_count
      FROM projects p
      LEFT JOIN reviews r ON p.id = r.project_id
      GROUP BY p.id, p.title, p.category
      ORDER BY p.id ASC
    `);
    const [reviews] = await db.query(`
      SELECT r.id, r.project_id, r.name, r.rating, r.content,
             p.title AS project_title, p.category AS project_category
      FROM reviews r
      JOIN projects p ON r.project_id = p.id
      ORDER BY r.id DESC
    `);

    res.render('reviews', {
      pageTitle: 'REVIEWS',
      activeMenu: 'reviews',
      company,
      projectSummaries,
      reviews,
      errorMessage: null,
    });
  } catch (err) {
    next(err);
  }
});

app.post('/reviews', async (req, res, next) => {
  try {
    const projectId = Number(req.body.project_id);
    const name = (req.body.name || '').trim();
    const rating = Number(req.body.rating);
    const content = (req.body.content || '').trim();

    if (
      !Number.isInteger(projectId) ||
      projectId <= 0 ||
      !name ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !content
    ) {
      const company = await getCompanyInfo();
      const [projectSummaries] = await db.query(`
        SELECT p.id, p.title, p.category,
               ROUND(AVG(r.rating), 1) AS avg_rating,
               COUNT(r.id) AS review_count
        FROM projects p
        LEFT JOIN reviews r ON p.id = r.project_id
        GROUP BY p.id, p.title, p.category
        ORDER BY p.id ASC
      `);
      const [reviews] = await db.query(`
        SELECT r.id, r.project_id, r.name, r.rating, r.content,
               p.title AS project_title, p.category AS project_category
        FROM reviews r
        JOIN projects p ON r.project_id = p.id
        ORDER BY r.id DESC
      `);

      return res.status(400).render('reviews', {
        pageTitle: 'REVIEWS',
        activeMenu: 'reviews',
        company,
        projectSummaries,
        reviews,
        errorMessage: '시공 사례, 고객 이름, 별점(1~5점), 리뷰 내용을 모두 올바르게 입력해 주세요.',
      });
    }

    await db.query(
      'INSERT INTO reviews (project_id, name, rating, content) VALUES (?, ?, ?, ?)',
      [projectId, name.slice(0, 50), rating, content]
    );

    res.redirect('/reviews');
  } catch (err) {
    next(err);
  }
});

app.get('/contact', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    res.render('contact', {
      pageTitle: 'CONTACT',
      activeMenu: 'contact',
      company,
      submitted: false,
      customerName: '',
    });
  } catch (err) {
    next(err);
  }
});

app.post('/contact', async (req, res, next) => {
  try {
    const company = await getCompanyInfo();
    const customerName = (req.body.name || '').trim();
    res.render('contact', {
      pageTitle: 'CONTACT',
      activeMenu: 'contact',
      company,
      submitted: true,
      customerName: customerName || '고객',
    });
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });
}

module.exports = app;
