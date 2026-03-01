import express from 'express'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import cors from 'cors'

import { startApacheMonitor } from './service/apachemonitor.js'

import storageRoutes from './routes/storage.js'
import healthRoutes from './routes/health.js'
import costRoutes from './routes/cost.js'
import connectDB from './config/db.js'


const app = express()

connectDB()

app.use(express.json())
app.use(cookieParser())

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 })

app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
}))

// app.use('/api/', limiter)
startApacheMonitor();

app.use('/api/storage', storageRoutes)
app.use('/api/health', healthRoutes)
app.use('/api/cost', costRoutes)



const PORT = process.env.PORT || 5001
app.listen(PORT, () => console.log(`Server running on ${PORT}`))
