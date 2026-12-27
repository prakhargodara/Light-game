// The consent form, shown on the first page.
//
// This is the form of prediction-experiment-main, adapted to an informal pilot: the investigator, the ethics
// board and the payment through Prolific of that study are left out, because they do not hold for this one.
// Before a study with recruited or paid participants, put the form approved for that study here.
const CONSENT_HTML = `
<p>
  You have been invited to take part in a research study to learn more about the cognitive mechanisms underlying
  memory, value-based learning, and decision-making. This is an informal pilot test of the study.
</p>

<p>
  If you agree to be in this study, you will play a simple game on your computer screen in which you make
  decisions, responding using key presses or mouse clicks.
</p>

<p>
  The study takes about 10 to 15 minutes. There are no known risks associated with your participation in this
  research beyond those of everyday life.
</p>

<p>
  Unless the researcher has told you otherwise, you will not be paid for taking part in this pilot test, and the
  bonus shown in the game is a score, not a payment.
</p>

<p>
  Although you will receive no direct benefits, this research may help the investigator understand the cognitive
  mechanisms underlying memory, value-based learning, and decision-making.
</p>

<p>
  We do not ask for your name. We record the keys you press and how long you take, basic information about your
  browser (such as its type and the size of its window), and your answers to a few questions at the end. The
  data are sent over the internet at the end of the study and kept in the researcher's cloud storage.
</p>

<p>
  Anonymized data with identifying information removed may be used in future research, shared with other
  researchers, or placed in a data repository without your additional consent.
</p>

<p>
  Participation in this study is voluntary. You may refuse to participate or withdraw at any time without
  penalty, by closing the browser window; nothing is saved in that case. You have the right to skip or not answer
  any questions you prefer not to answer.
</p>

<p>
  If there is anything about the study or your participation that is unclear or that you do not understand, if
  you have questions or wish to report a research-related problem, you may contact the researcher at
  <a href="mailto:${CONFIG.contactEmail}">${CONFIG.contactEmail}</a>.
</p>

<p>
  By clicking "I agree" below you are indicating that you are at least 18 years old, have read this consent form,
  and agree to participate in this research study. Please print a copy of this page for your records.
</p>
`
