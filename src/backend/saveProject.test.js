import initS3 from './lib/s3'
import { handler } from './saveProject'

jest.mock('./lib/s3', () => {
  const s3 = { getObject: jest.fn(), putObject: jest.fn() }
  return { __esModule: true, default: () => s3 }
})

const s3 = initS3()
const projectJson = JSON.stringify({ targets: [], meta: { agent: 'x' } })

const save = (extra) =>
  handler({
    body: JSON.stringify({
      data: projectJson,
      name: 'Mein Spiel',
      userId: 'user-1',
      ...extra,
    }),
  })

const savedCustom = () => {
  const call = s3.putObject.mock.calls.find(
    ([params]) =>
      params.Key.endsWith('.json') && !params.Key.endsWith('index.json')
  )
  return JSON.parse(call[0].Body).custom
}

beforeEach(() => {
  jest.resetAllMocks()
  s3.putObject.mockReturnValue({ promise: () => Promise.resolve() })
  s3.getObject.mockReturnValue({
    promise: () => Promise.reject({ code: 'NoSuchKey' }),
  })
})

test('stores only the name without lernspiel fields', async () => {
  expect((await save()).statusCode).toBe(200)
  expect(savedCustom()).toEqual({ name: 'Mein Spiel' })
})

test('stores a valid lernspiel and slide', async () => {
  await save({ eduId: '01', eduSlide: 4 })
  expect(savedCustom()).toEqual({
    name: 'Mein Spiel',
    eduId: '01',
    eduSlide: 4,
  })
})

test.each([
  [{ eduId: '../01', eduSlide: 4 }, { name: 'Mein Spiel' }],
  [{ eduId: 1, eduSlide: 4 }, { name: 'Mein Spiel' }],
  [{ eduId: 'x'.repeat(65) }, { name: 'Mein Spiel' }],
  [{ eduSlide: 4 }, { name: 'Mein Spiel' }],
  [
    { eduId: '01', eduSlide: -1 },
    { name: 'Mein Spiel', eduId: '01' },
  ],
  [
    { eduId: '01', eduSlide: 1.5 },
    { name: 'Mein Spiel', eduId: '01' },
  ],
  [
    { eduId: '01', eduSlide: '4' },
    { name: 'Mein Spiel', eduId: '01' },
  ],
  [
    { eduId: '01', eduSlide: 1000 },
    { name: 'Mein Spiel', eduId: '01' },
  ],
])('drops invalid lernspiel fields %j', async (extra, expected) => {
  expect((await save(extra)).statusCode).toBe(200)
  expect(savedCustom()).toEqual(expected)
})
