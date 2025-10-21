export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  jwt: {
    secret: process.env.JWT_SECRET || 'change_me',
    expiresIn: process.env.JWT_EXPIRES || '7d',
  },
  db: {
    url: process.env.DATABASE_URL,
  },
});
