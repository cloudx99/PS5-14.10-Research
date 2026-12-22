// Regel-Test: muss feuern
class BadHolder {
    CSSFontFace* m_rawBacking;      // POS: roher RefCounted-Pointer als Member
    FontFace* m_rawFace;
};

void badLambda() {
    auto stored = [this]() { return 1; };   // POS: [this]-Lambda
    stored();
}

void badManual() {
    CSSFontFace* p = nullptr;
    if (p) p->ref();                        // POS: manuelles ref
}

// Regel-Test: darf NICHT feuern
class GoodHolder {
    Ref<CSSFontFace> m_backing;             // NEG: Ref<>
    RefPtr<FontFace> m_face;                // NEG: RefPtr<>
};

void goodLambda() {
    auto local = [&](int x) { return x + 1; };  // NEG: [&] ohne this
    local(1);
    auto noCapture = [](int x) { return x; };   // NEG: []
    noCapture(2);
}
