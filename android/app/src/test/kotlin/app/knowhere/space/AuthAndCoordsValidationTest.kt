package app.knowhere.space

import app.knowhere.space.data.remote.ApiErrorResponse
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthAndCoordsValidationTest {

    private val coordsRegex = Regex("^[A-Z]{2}-\\d{4}$")
    private val emailRegex = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")
    private val json = Json { ignoreUnknownKeys = true }

    private fun formatCoordsInput(raw: String): String {
        val clean = raw.uppercase().replace(Regex("[^A-Z0-9]"), "").take(6)
        return if (clean.length > 2) {
            "${clean.substring(0, 2)}-${clean.substring(2)}"
        } else {
            clean
        }
    }

    @Test
    fun `coords formatter normalizes lowercase, strips symbols, and inserts hyphen`() {
        assertEquals("AB-1234", formatCoordsInput("ab1234"))
        assertEquals("AB-1234", formatCoordsInput("ab-1234"))
        assertEquals("AB-1234", formatCoordsInput("a b!@#1234extra"))
        assertEquals("A", formatCoordsInput("a"))
        assertEquals("", formatCoordsInput("   ---   "))
    }

    @Test
    fun `coords regex accepts valid AA-0000 and rejects invalid formats`() {
        assertTrue(coordsRegex.matches("AB-1234"))
        assertTrue(coordsRegex.matches("ZZ-0000"))
        assertFalse(coordsRegex.matches(""))
        assertFalse(coordsRegex.matches("AB1234"))
        assertFalse(coordsRegex.matches("12-3456"))
        assertFalse(coordsRegex.matches("AB-123"))
        assertFalse(coordsRegex.matches("ABC-1234"))
    }

    @Test
    fun `email regex validates standard emails and rejects malformed ones`() {
        assertTrue(emailRegex.matches("user@theknowhere.space"))
        assertTrue(emailRegex.matches("first.last+tag@example.co.uk"))
        assertFalse(emailRegex.matches(""))
        assertFalse(emailRegex.matches("   "))
        assertFalse(emailRegex.matches("user@"))
        assertFalse(emailRegex.matches("@example.com"))
        assertFalse(emailRegex.matches("user example@test.com"))
    }

    @Test
    fun `apiErrorResponse decodes server error payloads`() {
        val err = json.decodeFromString<ApiErrorResponse>("""{"error":"Those Coords did not match."}""")
        assertEquals("Those Coords did not match.", err.error)
    }
}
