// servidor-express-completo.js
const fs = require('fs');
const path = require('path');
const morgan = require('morgan');
const express = require('express'); 
const Joi = require('joi'); 

// 1. CREAR LA APP PRIMERO
const app = express();

// --- CONFIGURACIÓN DE LOGS ---
const accessLogStream = fs.createWriteStream(
    path.join(__dirname, 'access.log'),
    { flags: 'a' }
);

app.use(morgan('combined', { stream: accessLogStream }));
app.use(morgan('dev'));

// --- MIDDLEWARES GLOBALES ---
app.use(express.json());

// --- BASE DE DATOS SIMULADA ---
let tareas = [
    { id: 1, titulo: 'Aprender Express', descripcion: 'Completar tutorial', completada: false  },
    { id: 2, titulo: 'Crear API', descripcion: 'Implementar endpoints REST', completada: true },
    { id: 3, titulo: 'Testing', descripcion: 'Probar con Postman', completada: false } 
];

let siguienteId = 4;

// --- FUNCIONES HELPER ---
function encontrarTarea(id) {
    return tareas.find(t => t.id === parseInt(id)); 
}

// --- VALIDACIÓN CON JOI ---
const esquemaTarea = Joi.object({
    titulo: Joi.string().min(3).required().messages({
        'string.empty': 'El titulo es obligatorio',
        'string.min': 'El titulo debe tener al menos 3 caracteres',
        'any.required': 'El titulo es obligatorio'
    }),
    descripcion: Joi.string().allow('').optional(),
    completada: Joi.boolean().optional()
});

function validarTarea(datos) {
    const { error } = esquemaTarea.validate(datos, { abortEarly: false });
    if (error) {
        return error.details.map(det => det.message);
    }
    return [];
}

// --- RUTAS DE LA API ---

// GET - informacion de la API
app.get('/', (req, res) => {
    res.json({
        mensaje: 'API de gestion de tareas con Express',
        version: '1.0.0',
        endpoints: {
            'GET /': 'Esta informacion',
            'GET /tareas': 'Listar tareas',
            'GET /tareas/estadisticas': 'Ver estadísticas',
            'GET /tareas/exportar/csv': 'Descargar CSV',
            'GET /tareas/id': 'Obtener tarea especifica',
            'POST /tareas': 'Crear nueva tarea',
            'PUT /tareas/:id': 'Actualizar tarea existente',
            'PATCH /tareas/:id': 'Actualizar parcialmente una tarea',
            'DELETE /tareas/:id': 'Eliminar tarea'
        }
    });
});

// GET /tareas - Listar todas las tareas
app.get('/tareas', (req, res) => {
    let resultado = [...tareas]; 
    const { completada, q, ordenar } = req.query;

    // Filtrar por estado
    if (completada !== undefined) {
        const filtroCompletada = completada === 'true';
        resultado = resultado.filter(t => t.completada === filtroCompletada);
    }

    // Buscar por texto
    if (q) {
        const termino = q.toLowerCase();
        resultado = resultado.filter(t =>
            t.titulo.toLowerCase().includes(termino) ||
            t.descripcion.toLowerCase().includes(termino)
        );
    }

    // Ordenar
    if(ordenar === 'titulo') {
        resultado.sort((a, b) => a.titulo.localeCompare(b.titulo));
    } else if (ordenar === 'fecha') {
        resultado.reverse();
    }

    res.json({
        total: resultado.length,
        tareas: resultado,
        filtros: req.query
    });
}); // <--- ¡IMPORTANTE! Aquí se cierra correctamente la ruta /tareas

// --- RUTAS NUEVAS (HERMANAS, NO HIJAS) ---

// GET /tareas/estadisticas 
// (Va ANTES de /:id para evitar conflictos)
app.get('/tareas/estadisticas', (req, res) => {
    const total = tareas.length;
    const completadas = tareas.filter(t => t.completada).length;
    const pendientes = total - completadas;
    
    const masReciente = total > 0 
        ? [...tareas].sort((a, b) => new Date(b.fechaCreacion) - new Date(a.fechaCreacion))[0]
        : null;

    res.json({
        resumen: {
            total,
            completadas,
            pendientes,
            porcentajeCompletado: total > 0 ? `${((completadas / total) * 100).toFixed(1)}%` : '0%'
        },
        tareaMasReciente: masReciente
    });
});

// GET /tareas/exportar/csv
app.get('/tareas/exportar/csv', (req, res) => {
    let csv = 'ID,Titulo,Estado,Fecha Creacion\n';

    tareas.forEach(tarea => {
        const estado = tarea.completada ? 'Completada' : 'Pendiente';
        csv += `${tarea.id},"${tarea.titulo}","${estado}",${tarea.fechaCreacion}\n`;
    });

    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', 'attachment; filename="reporte_tareas.csv"');
    
    res.send(csv);
});

// GET /tareas/:id - Obtener tarea especifica
// (Esta va DESPUÉS de las rutas específicas como estadisticas o csv)
app.get('/tareas/:id', (req, res) => {
    const tarea = encontrarTarea(req.params.id);

    if (!tarea) {
        return res.status(404).json({ error: 'Tarea no encontrada' });
    }
    res.json(tarea);
});

// POST /tareas - Crear nueva tarea
app.post('/tareas', (req, res) => {
    const errores = validarTarea(req.body); 

    if (errores.length > 0) {
        return res.status(400).json({
            error: 'Datos invalidos',
            detalles: errores
        });
    }

    const nuevaTarea = {
        id: siguienteId++,
        titulo: req.body.titulo,
        descripcion: req.body.descripcion || '',
        completada: false,
        fechaCreacion: new Date().toISOString()
    };

    tareas.push(nuevaTarea);

    res.status(201).json({
        mensaje: 'Tarea creada exitosamente',
        tarea: nuevaTarea
    });
});

// PUT /tareas/:id - Actualizar tarea existente
app.put('/tareas/:id', (req, res) => {
    const tarea = encontrarTarea(req.params.id);

    if (!tarea) {
        return res.status(404).json({ error: 'Tarea no encontrada' });
    }

    const errores = validarTarea(req.body);

    if (errores.length > 0) {
        return res.status(400).json({
            error: 'Datos invalidos',
            detalles: errores
        });
    }

    // Actualizacion completa
    tarea.titulo = req.body.titulo;
    tarea.descripcion = req.body.descripcion || '';
    tarea.completada = req.body.completada || false;
    tarea.fechaActualizacion = new Date().toISOString();

    res.json({
        mensaje: 'Tarea actualizada exitosamente',
        tarea
    });
});

// PATCH /tareas/:id - Actualizar parcialmente una tarea
app.patch('/tareas/:id', (req, res) => {
    const tarea = encontrarTarea(req.params.id);

    if (!tarea) {
        return res.status(404).json({ error: 'Tarea no encontrada' });
    }

    if (req.body.titulo !== undefined) {
        if (typeof req.body.titulo !== 'string' || req.body.titulo.length < 3) {
            return res.status(400).json({ error: 'Titulo invalido' });
        }
        tarea.titulo = req.body.titulo;
    }
    if (req.body.descripcion !== undefined) {
        if (req.body.descripcion !== null && typeof req.body.descripcion !== 'string') {
            return res.status(400).json({ error: 'Descripcion invalida' });
        }
        tarea.descripcion = req.body.descripcion || '';
    }
    
    if (req.body.completada !== undefined) {
        if (typeof req.body.completada !== 'boolean') {
            return res.status(400).json({ error: 'Estado completada deber ser booleano' });
        }
        tarea.completada = req.body.completada;
    }

    tarea.fechaActualizacion = new Date().toISOString();

    res.json({
        mensaje: 'Tarea actualizada parcialmente exitosamente',
        tarea
    });
});

// DELETE /tareas/:id - Eliminar tarea
app.delete('/tareas/:id', (req, res) => {
    const indice = tareas.findIndex(t => t.id === parseInt(req.params.id));

    if (indice === -1) {
        return res.status(404).json({ error: 'Tarea no encontrada' });
    }

    const tareaEliminada = tareas.splice(indice, 1)[0];

    res.json({
        mensaje: 'Tarea eliminada exitosamente',
        tarea: tareaEliminada
    });
});

// Middleware de manejo de errores
app.use((error, req, res, next) => { 
    console.error('Error:', error);

    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'JSON invalido en la solicitud' });
    }

    res.status(500).json({
        error: 'Error interno del servidor',
        mensaje: process.env.NODE_ENV === 'development' ? error.message : 'Algo salio mal'
    });
});

// Middleware 404
app.use((req, res) => {
    res.status(404).json({
        error: 'Ruta no encontrada',
        metodo: req.method,
        ruta: req.url, 
        sugerencia: [
            'GET / - Informacion de la API',
            'GET /tareas - Listar tareas',
            'POST /tareas - Crear tarea'
        ]
    });
});

// Iniciar el servidor
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`API REST con Express.js ejecutándose en http://localhost:${PORT}`);
  console.log(` Documentación en http://localhost:${PORT}`);
  console.log(` Prueba los endpoints con curl o Postman`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nCerrando el servidor...');
    process.exit(0);
});