const express = require('express');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

const app = express();

// add your code here
   let todoItems = [
        {
            todoItemId: 0,
            name: 'an item',
            priority: 3,
            completed: false
        },
        {
            todoItemId: 1,
            name: 'another item',
            priority: 2,
            completed: false
        },
        {
            todoItemId: 2,
            name: 'a done item',
            priority: 1,
            completed: true
        }
    ];

    //middle
    if (process.env.NODE_ENV !== 'test') {
        app.use(morgan('dev'));
    }
    app.use(express.json());

    //log file
    const LOG_DIR = path.join(__dirname, '..', 'logs');
    const ERROR_LOG = path.join(LOG_DIR, 'error.log');

    function logError(err, req) {
        const line = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} - ${err.stack || err}\n`;
    try {
        fs.mkdirSync(LOG_DIR, { recursive: true});
        fs.appendFileSync(ERROR_LOG, line);
    } catch (e) {
        console.error('Could not write to error log:', e.message);
    }
}         

    function httpError(status, message) {
        const err = new Error(message);
        err.status = status;
        return err;
    }

    //escape
    function sanitizeText(value) {
        return value
        .trim()
        .replace(/--|;|\/\*|\*\//g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/`/g, '&#96;');
    }

    const isNonNegInt = (v) => Number.isInteger(v) && v >= 0;
    const isPosInt = (v) => Number.isInteger(v) && v >= 1;

    //check fields 

    function validateItem(body, { requireAll }) {
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw httpError(400, 'Request body must be a JSON object');
        }

        const allowed = ['todoItemId', 'name', 'priority' , 'completed'];
        const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
        if (unknown.length) {
            throw httpError(400, `Unknown fields(s): ${unknown.join(', ')}`); 
        }

        const clean = {};

        if (body.todoItemId !== undefined) {
            if (!isNonNegInt(body.todoItemId)) {
                throw httpError(400, 'todoItemId must be a non-negative integer');
            }
            clean.todoItemId = body.todoItemId;
        }
        if (body.name !== undefined) {
            if (typeof body.name !== 'string' || !body.name.trim()) {
                throw httpError(400, 'name must be a non-empty string');
            }
            const name = sanitizeText(body.name);
            if (!name) throw httpError(400, 'name must contain valid text');
            clean.name = name; 
        } else if (requireAll) {
            throw httpError(400, 'name is required');
        }
        if (body.priority !== undefined) {
            if (!isPosInt(body.priority)) {
                throw httpError(400, 'priority must be a positive integer');
            }
            clean.priority = body.priority;
        } else if (requireAll) {
            throw httpError(400, 'priority is required');
        }
        if (body.completed !== undefined) {
            if (typeof body.completed !== 'boolean') {
                throw httpError(400, 'completed must be a boolean');
            }
            clean.completed = body.completed;
        } else if (requireAll) {
            clean.completed = false;
        }
        return clean;
    }

    function findIndexOr404(id) {
        const index = todoItems.findIndex((item) => item.todoItemId === id);
        if (index === -1) throw httpError(404, `Todo item ${id} not found`);
        return index;
    }

    const nextId = () =>
        todoItems.reduce((max, item) => Math.max(max, item.todoItemId), -1) + 1;

    //status and uptime
    app.get('/', (req, res) => {
        res.status(200).json({
            status: 'ok',
            uptime: Math.floor(process.uptime())
        });
    });

    //read all items
    app.get('/api/TodoItems', (req, res) => {
        res.status(200).json(todoItems);
    });
    
    //filters
    app.get('/api/TodoItems/complete', (req, res) => {
        res.status(200).json(todoItems.filter((item) => item.completed));
    });
    app.get('/api/TodoItems/incomplete', (req, res) => {
        res.status(200).json(todoItems.filter((item) => !item.completed));
    });
    
    //read one
    app.get('/api/TodoItems/:number(\\d+)', (req, res) => {
        const id = Number(req.params.number);
        res.status(200).json(todoItems[findIndexOr404(id)]);
    });
    //create
    app.post('/api/TodoItems', (req, res) => {
        const item = validateItem(req.body, { requireAll: true });
        const newItem = {
            todoItemId: item.todoItemId !== undefined ? item.todoItemId : nextId(),
            name: item.name,
            priority: item.priority,
            completed: item.completed
        };
        const existing = todoItems.findIndex((i) => i.todoItemId === newItem.todoItemId);
        if (existing === -1) {
            todoItems.push(newItem);
        } else {
            todoItems[existing] = newItem;
        }
        res.status(201).json(newItem);
    });
    //replace an item
    app.put('/api/TodoItems/:number(\\d+)', (req, res) => {
        const id = Number(req.params.number);
        const index = findIndexOr404(id);
        const item = validateItem(req.body, { requireAll: true});
        if (item.todoItemId !== undefined && item.todoItemId  !== id) {
            throw httpError(400, 'todoItemId in body does not match URL');
        }
        todoItems[index] = {
         todoItemId: id,
            name: item.name,
            priority: item.priority,
            completed: item.completed   
        };
        res.status(200).json(todoItems[index]);
    });

    //updates
    app.patch('/api/TodoItems/:number(\\d+)', (req, res) => {
        const id = Number(req.params.number);
        const index = findIndexOr404(id);
        const changes = validateItem(req.body, { requireAll: false});
        if (changes.todoItemId !== undefined && changes.todoItemId  !== id) {
            throw httpError(400, 'todoItemId cannot be changed');
        }
        todoItems[index] = { ...todoItems[index], ...changes, todoItemId: id };
        res.status(200).json(todoItems[index]);
    });

//delete
    app.delete('/api/TodoItems/:number(\\d+)', (req, res) => {
        const id = Number(req.params.number);
        const index = findIndexOr404(id);
        const [deleted] = todoItems.splice(index, 1);
        res.status(200).json(deleted);
    });

    //unknown
    app.use((req, res, next) => {
        next(httpError(404, `Route ${req.method} ${req.originalUrl} not found`));
    });
    //central error
    app.use((err, req, res, next) => {
        if (err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Malformed JSON in request body'});
        }
        const status = err.status && err.status < 500 ? err.status : 500;
        if (status === 500) {
            logError(err, req);
            return res.status(500).json({ error: 'Internal server error'});
        }
        res.status(status).json({ error: err.message });
    });

    


module.exports = app;
