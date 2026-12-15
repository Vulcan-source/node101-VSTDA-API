const server = require('./app');

// write your code here
const PORT = process.env.PORT || 8484;

server.listen(PORT, () => {
    console.log(`VSTDA API listening on http://localhost:${PORT}`);
});