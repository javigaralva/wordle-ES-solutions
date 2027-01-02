import fs from 'fs/promises'
import path from 'path'
import { getGameIdFromDate } from './services/getGameIdFromDate'

type SourceSolution = {
    id: number
    solution: string
}

type TargetSolution = {
    gameId: number
    word: string
}

type SyncOptions = {
    sourceDirectory: string
    targetDirectory: string
    now?: Date
}

const SOLUTION_SOURCES = [
    { source: 'normal', target: 'solutions-normal.json', wordleType: 'NORMAL' as const },
    { source: 'tildes', target: 'solutions-accent.json', wordleType: 'ACCENT' as const },
]

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJsonArray(filePath: string): Promise<unknown[]> {
    const parsed: unknown = JSON.parse(await fs.readFile(filePath, 'utf8'))
    if (!Array.isArray(parsed)) {
        throw new Error(`Expected a JSON array in ${filePath}`)
    }
    return parsed
}

function readSourceSolutions(values: unknown[], filePath: string): SourceSolution[] {
    return values.map((value, index) => {
        if (
            !isRecord(value)
            || typeof value.id !== 'number'
            || !Number.isSafeInteger(value.id)
            || value.id < 1
            || typeof value.solution !== 'string'
            || value.solution.length === 0
        ) {
            throw new Error(`Invalid source solution at ${filePath}[${index}]`)
        }
        return { id: value.id, solution: value.solution }
    })
}

function readTargetSolutions(values: unknown[], filePath: string): TargetSolution[] {
    return values.map((value, index) => {
        if (
            !isRecord(value)
            || typeof value.gameId !== 'number'
            || !Number.isSafeInteger(value.gameId)
            || value.gameId < 1
            || typeof value.word !== 'string'
            || value.word.length === 0
        ) {
            throw new Error(`Invalid target solution at ${filePath}[${index}]`)
        }
        return { gameId: value.gameId, word: value.word }
    })
}

function assertUniqueIds(solutions: TargetSolution[], filePath: string): void {
    const seen = new Set<number>()
    for (const { gameId } of solutions) {
        if (seen.has(gameId)) {
            throw new Error(`Duplicate gameId ${gameId} in ${filePath}`)
        }
        seen.add(gameId)
    }
}

export async function syncSolutions({ sourceDirectory, targetDirectory, now = new Date() }: SyncOptions) {
    const writes: Array<{ filePath: string; solutions: TargetSolution[]; added: number }> = []
    const conflicts: string[] = []

    for (const { source, target, wordleType } of SOLUTION_SOURCES) {
        const sourcePath = path.join(sourceDirectory, 'solutions', `${source}.json`)
        const targetPath = path.join(targetDirectory, 'solutions', target)
        const sourceSolutions = readSourceSolutions(await readJsonArray(sourcePath), sourcePath)
        const targetSolutions = readTargetSolutions(await readJsonArray(targetPath), targetPath)
        assertUniqueIds(targetSolutions, targetPath)

        const currentGameId = getGameIdFromDate(wordleType, now)
        const existingById = new Map(targetSolutions.map(solution => [solution.gameId, solution.word]))
        const sourceIds = new Set<number>()
        const missing: TargetSolution[] = []

        for (const { id, solution } of sourceSolutions) {
            if (sourceIds.has(id)) {
                throw new Error(`Duplicate source id ${id} in ${sourcePath}`)
            }
            sourceIds.add(id)

            if (id > currentGameId) continue

            const existingWord = existingById.get(id)
            if (existingWord === undefined) {
                missing.push({ gameId: id, word: solution })
            } else if (existingWord !== solution) {
                conflicts.push(`${targetPath}: gameId ${id} has "${existingWord}" but source has "${solution}"`)
            }
        }

        writes.push({
            filePath: targetPath,
            solutions: [...targetSolutions, ...missing],
            added: missing.length,
        })
    }

    if (conflicts.length > 0) {
        throw new Error(`Solution sync conflicts:\n${conflicts.map(conflict => `- ${conflict}`).join('\n')}`)
    }

    for (const { filePath, solutions, added } of writes) {
        if (added === 0) {
            console.log(`No missing solutions for ${path.basename(filePath)}`)
            continue
        }
        await fs.writeFile(filePath, JSON.stringify(solutions, null, 2))
        console.log(`Added ${added} solution(s) to ${path.basename(filePath)}`)
    }
}

if (require.main === module) {
    syncSolutions({
        sourceDirectory: path.resolve(process.argv[2] ?? 'fetch-wordle-solutions'),
        targetDirectory: process.cwd(),
    }).catch(error => {
        console.error(error)
        process.exitCode = 1
    })
}
