package app.knowhere.space

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class NavigationKeysTest {
    @Test
    fun `Main and Recover NavKeys are serializable`() {
        val json = Json
        assertEquals(Main, json.decodeFromString<Main>(json.encodeToString(Main)))
        assertEquals(Recover, json.decodeFromString<Recover>(json.encodeToString(Recover)))
    }
}
