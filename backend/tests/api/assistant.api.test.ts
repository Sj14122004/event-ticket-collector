import { AssistantService } from '../../src/modules/assistant/assistantService'
import { createTestAppWithAsha } from '../support/testApp'

const assistantService = new AssistantService({
  sources: {
    searchEvents: async () => [],
    myBookings: async () => [],
    rewards: async () => ({ points: 0, tier: 'Bronze', perk: '', nextTier: null }),
    cities: async () => [],
  },
})

describe('POST /api/assistant', () => {
  it('needs a session', async () => {
    const { api } = await createTestAppWithAsha({ assistantService })
    const res = await api.post('/api/assistant').send({ message: 'hi' }).expect(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })

  it('answers a signed-in user', async () => {
    const { api, ashaCookie } = await createTestAppWithAsha({ assistantService })
    const res = await api.post('/api/assistant').set('Cookie', ashaCookie).send({ message: 'any discount?' }).expect(200)
    expect(res.body.reply.text).toContain('FLASH20')
  })

  it.each([
    ['an empty message', { message: '   ' }],
    ['a very long message', { message: 'a'.repeat(501) }],
    ['no message', {}],
  ])('rejects %s', async (_case, body) => {
    const { api, ashaCookie } = await createTestAppWithAsha({ assistantService })
    const res = await api.post('/api/assistant').set('Cookie', ashaCookie).send(body).expect(400)
    expect(res.body.error.fields.message).toBeDefined()
  })
})
